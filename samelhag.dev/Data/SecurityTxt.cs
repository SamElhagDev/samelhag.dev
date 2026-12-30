namespace samelhag.dev.Data;

/// <summary>/.well-known/security.txt (RFC 9116): where to report a vulnerability.</summary>
public static class SecurityTxt
{
    // Expires is required and should be under a year away; computing it keeps the file from going stale.
    public static string Text(DateTimeOffset now) =>
        $"""
        Contact: {SiteInfo.BaseUrl}/contact
        Expires: {now.UtcDateTime.AddMonths(6):yyyy-MM-dd}T00:00:00Z
        Canonical: {SiteInfo.BaseUrl}/.well-known/security.txt

        """.ReplaceLineEndings("\n");
}
