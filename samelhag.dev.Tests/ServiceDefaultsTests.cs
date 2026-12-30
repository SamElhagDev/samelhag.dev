using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace samelhag.dev.Tests;

/// <summary>The Aspire service defaults: health endpoints in Development only, and the OTLP exporter switch.</summary>
public class ServiceDefaultsTests
{
    // Same client as SiteFactory.CreateSiteClient, for factories derived with WithWebHostBuilder.
    private static HttpClient CreateSiteClient(WebApplicationFactory<Program> factory) =>
        factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://samelhag.dev"),
            AllowAutoRedirect = false,
        });

    [Theory]
    [InlineData("/health")]
    [InlineData("/alive")]
    public async Task Development_exposes_the_health_endpoints(string path)
    {
        using var factory = new SiteFactory().WithWebHostBuilder(builder => builder.UseEnvironment("Development"));
        using var client = CreateSiteClient(factory);

        var response = await client.GetAsync(path, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
    }

    [Theory]
    [InlineData("/health")]
    [InlineData("/alive")]
    public async Task Production_does_not_expose_the_health_endpoints(string path)
    {
        using var factory = new SiteFactory();
        using var client = CreateSiteClient(factory);

        var response = await client.GetAsync(path, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Starts_with_the_OTLP_exporter_configured()
    {
        using var factory = new SiteFactory().WithWebHostBuilder(builder =>
            builder.UseSetting("OTEL_EXPORTER_OTLP_ENDPOINT", "http://127.0.0.1:4317"));
        using var client = CreateSiteClient(factory);

        var response = await client.GetAsync("/", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
