using System.ComponentModel.DataAnnotations;

namespace samelhag.dev.Services;

/// <summary>SMTP settings. The annotated ones are checked at startup (see <see cref="ContactFormServices"/>).</summary>
public class EmailSettings
{
    [Required]
    public string Host { get; set; } = string.Empty;

    [Range(1, 65535)]
    public int Port { get; set; } = 587;

    [Required, EmailAddress]
    public string SenderEmail { get; set; } = string.Empty;

    public string SenderName { get; set; } = string.Empty;

    // Optional: without them the form reports a send failure and the rest of the site works.
    public string Username { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;

    [Required, EmailAddress]
    public string RecipientEmail { get; set; } = string.Empty;
}
