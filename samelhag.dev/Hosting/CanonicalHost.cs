using samelhag.dev.Data;

namespace samelhag.dev.Hosting;

public static class CanonicalHost
{
    /// <summary>
    /// Sends www.samelhag.dev to samelhag.dev permanently. The target is built from the site's own HTTPS
    /// address rather than the request's scheme, because behind the reverse proxy that scheme can be http.
    /// </summary>
    public static IApplicationBuilder UseCanonicalHost(this IApplicationBuilder app) =>
        app.Use(async (context, next) =>
        {
            var request = context.Request;
            if (request.Host.Host.StartsWith("www.", StringComparison.OrdinalIgnoreCase))
            {
                context.Response.Redirect(
                    SiteInfo.BaseUrl + request.Path.ToUriComponent() + request.QueryString.ToUriComponent(),
                    permanent: true, preserveMethod: true);
                return;
            }

            await next();
        });
}
