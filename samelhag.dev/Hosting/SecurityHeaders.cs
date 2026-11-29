using System.Security.Cryptography;
using samelhag.dev.Services;

namespace samelhag.dev.Hosting;

public static class SecurityHeaders
{
    /// <summary>
    /// Sets the Content-Security-Policy (with a fresh nonce per request, read back through
    /// <see cref="CspNonce"/>) and the other response security headers.
    /// Register it after UseExceptionHandler, so re-executed error responses get the headers too:
    /// the exception handler clears the response on its way back out.
    /// </summary>
    public static IApplicationBuilder UseSecurityHeaders(this IApplicationBuilder app) =>
        app.Use(async (context, next) =>
        {
            // A hash will not do for the inline import map: it embeds asset fingerprints, so it changes
            // on any deploy that touches a collocated .razor.js file.
            var nonce = Convert.ToBase64String(RandomNumberGenerator.GetBytes(16));
            context.Items[CspNonce.ItemKey] = nonce;

            var headers = context.Response.Headers;
            headers["Content-Security-Policy"] = ContentSecurityPolicy(nonce);
            headers["X-Content-Type-Options"] = "nosniff";
            headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
            headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";
            // Redundant next to frame-ancestors, kept for browsers that predate it.
            headers["X-Frame-Options"] = "DENY";

            await next();
        });

    // script-src needs no 'unsafe-eval': that is a Blazor WebAssembly requirement, not Server.
    // style-src does need 'unsafe-inline', because MudBlazor and Blazor's own reconnect overlay
    // both set styles directly on elements. jsdelivr is KaTeX, loaded on demand with SRI hashes.
    private static string ContentSecurityPolicy(string nonce) => string.Join("; ",
        "default-src 'self'",
        $"script-src 'self' 'nonce-{nonce}' https://cdn.jsdelivr.net",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
        "font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net",
        "img-src 'self' data:",
        "connect-src 'self'",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "object-src 'none'",
        "form-action 'self'");
}
