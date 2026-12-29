using System.ComponentModel.DataAnnotations;
using Microsoft.Extensions.Options;
using MimeKit;
using samelhag.dev.Models;

namespace samelhag.dev.Services;

public class EmailService(
    IOptions<EmailSettings> options,
    ContactRateLimiter rateLimiter,
    IMailSender sender,
    ILogger<EmailService> logger) : IEmailService
{
    private readonly EmailSettings _settings = options.Value;

    public async Task<ContactSendResult> SendContactEmailAsync(ContactFormModel model)
    {
        // The component validates too, but a Blazor Server circuit can be driven directly, so the
        // component's check is not authoritative. This is the boundary that has to hold.
        Validate(model);

        if (!rateLimiter.TryAcquire())
        {
            ContactLog.RateLimited(logger);
            return ContactSendResult.RateLimited;
        }

        await sender.SendAsync(BuildMessage(model));
        ContactLog.Sent(logger);
        return ContactSendResult.Sent;
    }

    private MimeMessage BuildMessage(ContactFormModel model)
    {
        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(_settings.SenderName, _settings.SenderEmail));
        message.To.Add(MailboxAddress.Parse(_settings.RecipientEmail));
        // The address alone. Parse also accepts "Name <address>", and a display name there can carry
        // encoded line breaks into the header.
        message.ReplyTo.Add(new MailboxAddress(null, MailboxAddress.Parse(model.Email).Address));
        message.Subject = $"Contact Form: {model.Subject}";

        message.Body = new TextPart("plain")
        {
            Text = $"""
                New contact form submission from samelhag.dev.

                Name: {model.FirstName} {model.LastName}
                Email: {model.Email}
                Subject: {model.Subject}

                Message:
                {model.Message}
                """
        };

        return message;
    }

    // Only the attributes' own messages are surfaced, never the submitted values.
    private static void Validate(ContactFormModel model)
    {
        var results = new List<ValidationResult>();
        if (Validator.TryValidateObject(model, new ValidationContext(model), results, validateAllProperties: true))
        {
            return;
        }

        throw new ValidationException(
            "Contact form failed server-side validation: " +
            string.Join("; ", results.Select(result => result.ErrorMessage)));
    }
}
