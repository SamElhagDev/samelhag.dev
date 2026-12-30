using System.Globalization;
using System.Net;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using samelhag.dev.Data;

namespace samelhag.dev.Tests;

/// <summary>What a browser, crawler or uptime monitor gets back from the running site.</summary>
public partial class SiteEndpointTests(SiteFactory factory) : IClassFixture<SiteFactory>
{
    private readonly HttpClient _client = factory.CreateSiteClient();

    // Every listed page, plus the About page's second view.
    public static TheoryData<string> Pages =>
        new([.. SitePages.All.Select(page => page.Path), "/about?view=model"]);

    [Theory]
    [MemberData(nameof(Pages))]
    public async Task Every_page_renders(string path)
    {
        var response = await _client.GetAsync(path, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
        var html = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        Assert.Contains("<h1", html);
        // Search engines cut descriptions off at about 160 characters.
        var description = WebUtility.HtmlDecode(Description().Match(html).Groups[1].Value);
        Assert.InRange(description.Length, 1, 160);
    }

    [Theory]
    [MemberData(nameof(Pages))]
    public async Task Every_page_answers_HEAD(string path)
    {
        var response = await _client.SendAsync(new HttpRequestMessage(HttpMethod.Head, path), TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Only_the_contact_page_loads_MudBlazor()
    {
        foreach (var path in SitePages.All.Select(page => page.Path))
        {
            var html = await _client.GetStringAsync(path, TestContext.Current.CancellationToken);

            Assert.Equal(path == "/contact", html.Contains("href=\"_content/MudBlazor/", StringComparison.Ordinal));
            Assert.Equal(path == "/contact", html.Contains("src=\"_content/MudBlazor/", StringComparison.Ordinal));
        }
    }

    [Fact]
    public async Task Unknown_paths_get_the_not_found_page_with_a_404()
    {
        var response = await _client.GetAsync("/no-such-page", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var html = await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        Assert.Contains("noindex", html);
    }

    [Fact]
    public async Task Pages_carry_the_security_headers()
    {
        var response = await _client.GetAsync("/", TestContext.Current.CancellationToken);
        var headers = response.Headers;

        var csp = Assert.Single(headers.GetValues("Content-Security-Policy"),
            value => value.Contains("default-src 'self'"));
        Assert.Contains("frame-ancestors 'none'", csp);
        Assert.Contains("object-src 'none'", csp);
        Assert.DoesNotContain("unsafe-eval", csp);
        Assert.DoesNotContain("https:", csp); // everything is served from the site itself

        Assert.Equal("nosniff", Assert.Single(headers.GetValues("X-Content-Type-Options")));
        Assert.Equal("DENY", Assert.Single(headers.GetValues("X-Frame-Options")));
        Assert.Equal("strict-origin-when-cross-origin", Assert.Single(headers.GetValues("Referrer-Policy")));
        Assert.True(headers.Contains("Permissions-Policy"));
        Assert.True(headers.Contains("Strict-Transport-Security"));
    }

    [Fact]
    public async Task Inline_scripts_carry_the_request_nonce_and_it_changes_per_request()
    {
        var first = await NonceAndHtmlAsync();
        var second = await NonceAndHtmlAsync();

        Assert.NotEqual(first.Nonce, second.Nonce);

        // Every inline script (import map, JSON-LD) must carry the nonce or the CSP blocks it.
        foreach (Match script in InlineScript().Matches(first.Html))
        {
            // Razor HTML-encodes the attribute (+ becomes &#x2B;); browsers decode it before the CSP check.
            Assert.Contains($"nonce=\"{first.Nonce}\"", WebUtility.HtmlDecode(script.Value));
        }
    }

    [Fact]
    public async Task Not_found_page_also_gets_the_security_headers()
    {
        var response = await _client.GetAsync("/no-such-page", TestContext.Current.CancellationToken);

        Assert.True(response.Headers.Contains("Content-Security-Policy"));
    }

    [Fact]
    public async Task Http_redirects_to_https()
    {
        using var http = factory.CreateClient(new() { BaseAddress = new Uri("http://samelhag.dev"), AllowAutoRedirect = false });

        var response = await http.GetAsync("/", TestContext.Current.CancellationToken);

        Assert.True((int)response.StatusCode is >= 300 and < 400);
        Assert.Equal(Uri.UriSchemeHttps, response.Headers.Location?.Scheme);
    }

    [Theory]
    [InlineData("127.0.0.1", true)]
    [InlineData("192.0.2.10", true)]    // the configured proxy
    [InlineData("203.0.113.9", false)]
    public async Task Only_the_proxy_can_say_the_visitor_used_https(string sender, bool trusted)
    {
        await using var site = factory.WithWebHostBuilder(builder => builder.UseSetting("ReverseProxyAddress", "192.0.2.10"));

        var context = await site.Server.SendAsync(request =>
        {
            request.Request.Method = HttpMethods.Get;
            request.Request.Scheme = Uri.UriSchemeHttp;
            request.Request.Host = new HostString("samelhag.dev");
            request.Request.Path = "/contact";
            request.Request.Headers["X-Forwarded-Proto"] = Uri.UriSchemeHttps;
            request.Connection.RemoteIpAddress = IPAddress.Parse(sender);
        }, TestContext.Current.CancellationToken);

        if (trusted)
        {
            Assert.Equal(StatusCodes.Status200OK, context.Response.StatusCode);
            Assert.Contains("; secure", context.Response.Headers.SetCookie.ToString(), StringComparison.OrdinalIgnoreCase);
            Assert.Equal("max-age=15768000; includeSubDomains; preload", context.Response.Headers.StrictTransportSecurity.ToString());
        }
        else
        {
            Assert.Equal(StatusCodes.Status307TemporaryRedirect, context.Response.StatusCode);
        }
    }

    [Fact]
    public async Task Www_redirects_to_the_main_address()
    {
        // Plain http, as the app may see it behind the proxy: the target still has to be https.
        using var www = factory.CreateClient(new() { BaseAddress = new Uri("http://www.samelhag.dev"), AllowAutoRedirect = false });

        var response = await www.GetAsync("/about?view=model", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.PermanentRedirect, response.StatusCode);
        Assert.Equal("https://samelhag.dev/about?view=model", response.Headers.Location?.OriginalString);
    }

    [Fact]
    public async Task Security_txt_has_a_contact_and_a_future_expiry()
    {
        var response = await _client.GetAsync("/.well-known/security.txt", TestContext.Current.CancellationToken);

        Assert.Equal("text/plain", response.Content.Headers.ContentType?.MediaType);
        var lines = (await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken)).Split('\n');
        Assert.Contains("Contact: https://samelhag.dev/contact", lines);
        var expires = Assert.Single(lines, line => line.StartsWith("Expires: ", StringComparison.Ordinal))["Expires: ".Length..];
        Assert.InRange(DateTimeOffset.Parse(expires, CultureInfo.InvariantCulture),
            DateTimeOffset.UtcNow.AddMonths(5), DateTimeOffset.UtcNow.AddYears(1));
    }

    [Fact]
    public async Task Every_file_the_stylesheets_name_is_served()
    {
        foreach (var (folder, file) in new[] { ("/", "app.css"), ("/lib/katex/", "katex.min.css") })
        {
            var css = await _client.GetStringAsync(folder + file, TestContext.Current.CancellationToken);
            var fonts = FontFile().Matches(css).Select(match => match.Groups[1].Value).ToList();
            Assert.NotEmpty(fonts);
            foreach (var font in fonts)
            {
                Assert.Equal(HttpStatusCode.OK, (await _client.GetAsync(folder + font, TestContext.Current.CancellationToken)).StatusCode);
            }
        }
    }

    [Theory]
    [InlineData("/lib/katex/katex.min.js")]
    [InlineData("/lib/katex/auto-render.min.js")]
    [InlineData("/robots.txt")]
    [InlineData("/sitemap.xml")]
    [InlineData("/site.webmanifest")]
    public async Task Fixed_address_files_are_served(string path)
    {
        var response = await _client.GetAsync(path, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private async Task<(string Nonce, string Html)> NonceAndHtmlAsync()
    {
        var response = await _client.GetAsync("/");
        var csp = response.Headers.GetValues("Content-Security-Policy").First(v => v.Contains("script-src"));
        var nonce = NonceInPolicy().Match(csp).Groups[1].Value;
        Assert.NotEmpty(nonce);
        return (nonce, await response.Content.ReadAsStringAsync());
    }

    [GeneratedRegex(@"'nonce-([^']+)'")]
    private static partial Regex NonceInPolicy();

    [GeneratedRegex(@"name=""description"" content=""([^""]*)""")]
    private static partial Regex Description();

    // KaTeX also lists .woff and .ttf fallbacks, which no supported browser asks for and are not shipped.
    [GeneratedRegex(@"url\(['""]?([^)'""]+\.woff2)")]
    private static partial Regex FontFile();

    // <script> tags with no src attribute, i.e. the inline ones.
    [GeneratedRegex(@"<script(?![^>]*\ssrc=)[^>]*>")]
    private static partial Regex InlineScript();
}
