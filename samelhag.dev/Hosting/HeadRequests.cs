namespace samelhag.dev.Hosting;

public static class HeadRequests
{
    /// <summary>
    /// Page endpoints accept only GET and POST by default, so HEAD (used by uptime monitors and link
    /// checkers) gets a 405. This adds HEAD wherever GET is allowed; the server sends the GET headers
    /// without a body.
    /// </summary>
    public static TBuilder AllowHeadRequests<TBuilder>(this TBuilder builder)
        where TBuilder : IEndpointConventionBuilder
    {
        builder.Add(endpoint =>
        {
            if (endpoint.Metadata.OfType<HttpMethodMetadata>().FirstOrDefault() is { } methods
                && methods.HttpMethods.Contains(HttpMethods.Get)
                && !methods.HttpMethods.Contains(HttpMethods.Head))
            {
                endpoint.Metadata.Remove(methods);
                endpoint.Metadata.Add(new HttpMethodMetadata([.. methods.HttpMethods, HttpMethods.Head]));
            }
        });
        return builder;
    }
}
