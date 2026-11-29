using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace samelhag.dev.Tests;

/// <summary>Runs the real site in memory. Production settings throughout, including host filtering.</summary>
public sealed class SiteFactory : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        // Production, so the tests see the HSTS, exception-handler and header setup that is deployed.
        builder.UseEnvironment("Production");

        // The in-memory server has no HTTPS endpoint, so tell the redirect middleware where HTTPS is.
        builder.UseSetting("https_port", "443");
    }

    /// <summary>
    /// An HTTPS client addressed to the production host (ASP.NET skips HSTS for localhost) that does not
    /// follow redirects, so a redirect shows up as one.
    /// </summary>
    public HttpClient CreateSiteClient() => CreateClient(new WebApplicationFactoryClientOptions
    {
        BaseAddress = new Uri("https://samelhag.dev"),
        AllowAutoRedirect = false,
    });
}
