using System.Net;
using Microsoft.AspNetCore.HttpOverrides;

namespace samelhag.dev.Hosting;

public static class ReverseProxy
{
    /// <summary>
    /// Lets nginx, which ends the HTTPS connection, say that the visitor used HTTPS. Only this machine is trusted
    /// to say so, plus the address in the ReverseProxyAddress setting when nginx runs on another one.
    /// </summary>
    public static IServiceCollection AddReverseProxy(this IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<ForwardedHeadersOptions>(options =>
        {
            options.ForwardedHeaders = ForwardedHeaders.XForwardedProto;
            if (configuration["ReverseProxyAddress"] is { Length: > 0 } address)
            {
                options.KnownProxies.Add(IPAddress.Parse(address));
            }
        });

        // By default the antiforgery cookie is never marked Secure, even over HTTPS.
        services.AddAntiforgery(options => options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest);

        // The same policy nginx sends: browsers use the first header they get, and the default is a weaker one.
        return services.AddHsts(options =>
        {
            options.MaxAge = TimeSpan.FromSeconds(15_768_000);
            options.IncludeSubDomains = true;
            options.Preload = true;
        });
    }
}
