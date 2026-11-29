using System.ComponentModel.DataAnnotations;

namespace samelhag.dev.Models;

public class ContactFormModel
{
    [Required(ErrorMessage = "First name is required")]
    [MaxLength(100, ErrorMessage = "First name cannot exceed 100 characters")]
    public string FirstName { get; set; } = string.Empty;

    [Required(ErrorMessage = "Last name is required")]
    [MaxLength(100, ErrorMessage = "Last name cannot exceed 100 characters")]
    public string LastName { get; set; } = string.Empty;

    [Required(ErrorMessage = "Email is required")]
    [EmailAddress(ErrorMessage = "Invalid email address")]
    [MaxLength(254, ErrorMessage = "Email cannot exceed 254 characters")]
    public string Email { get; set; } = string.Empty;

    [Required(ErrorMessage = "Subject is required")]
    [MaxLength(200, ErrorMessage = "Subject cannot exceed 200 characters")]
    public string Subject { get; set; } = string.Empty;

    [Required(ErrorMessage = "Message is required")]
    [MaxLength(10000, ErrorMessage = "Message cannot exceed 10,000 characters")]
    public string Message { get; set; } = string.Empty;

    /// <summary>
    /// Honeypot. The field is hidden from people and assistive tech, so anything typed into it came from a bot.
    /// </summary>
    public string Website { get; set; } = string.Empty;
}
