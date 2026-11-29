using System.Net;
using System.Text.RegularExpressions;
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
        var response = await _client.GetAsync(path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
        var html = await response.Content.ReadAsStringAsync();
        Assert.Contains("<h1", html);
    }

    [Theory]
    [MemberData(nameof(Pages))]
    public async Task Every_page_answers_HEAD(string path)
    {
        var response = await _client.SendAsync(new HttpRequestMessage(HttpMethod.Head, path));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Unknown_paths_get_the_not_found_page_with_a_404()
    {
        var response = await _client.GetAsync("/no-such-page");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var html = await response.Content.ReadAsStringAsync();
        Assert.Contains("noindex", html);
    }

    [Fact]
    public async Task Pages_carry_the_security_headers()
    {
        var response = await _client.GetAsync("/");
        var headers = response.Headers;

        var csp = Assert.Single(headers.GetValues("Content-Security-Policy"),
            value => value.Contains("default-src 'self'"));
        Assert.Contains("frame-ancestors 'none'", csp);
        Assert.Contains("object-src 'none'", csp);
        Assert.DoesNotContain("unsafe-eval", csp);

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
        var response = await _client.GetAsync("/no-such-page");

        Assert.True(response.Headers.Contains("Content-Security-Policy"));
    }

    [Fact]
    public async Task Http_redirects_to_https()
    {
        using var http = factory.CreateClient(new() { BaseAddress = new Uri("http://samelhag.dev"), AllowAutoRedirect = false });

        var response = await http.GetAsync("/");

        Assert.True((int)response.StatusCode is >= 300 and < 400);
        Assert.Equal(Uri.UriSchemeHttps, response.Headers.Location?.Scheme);
    }

    [Theory]
    [InlineData("/robots.txt")]
    [InlineData("/sitemap.xml")]
    [InlineData("/site.webmanifest")]
    public async Task Crawler_files_are_served(string path)
    {
        var response = await _client.GetAsync(path);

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

    // <script> tags with no src attribute, i.e. the inline ones.
    [GeneratedRegex(@"<script(?![^>]*\ssrc=)[^>]*>")]
    private static partial Regex InlineScript();
}
