using MailKit;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Options;
using MimeKit;

namespace samelhag.dev.Services;

/// <summary>Delivers a finished message. Split from <see cref="EmailService"/> so the rules can be tested without SMTP.</summary>
public interface IMailSender
{
    Task SendAsync(MimeMessage message, CancellationToken cancellationToken = default);
}

/// <summary>Sends through the configured SMTP account over STARTTLS, one connection per message.</summary>
public sealed class SmtpMailSender(IOptions<EmailSettings> options) : IMailSender
{
    private readonly EmailSettings _settings = options.Value;

    public async Task SendAsync(MimeMessage message, CancellationToken cancellationToken = default)
    {
        using var client = new SmtpClient();
        try
        {
            await client.ConnectAsync(_settings.Host, _settings.Port, SecureSocketOptions.StartTls, cancellationToken);
            await client.AuthenticateAsync(_settings.Username, _settings.Password, cancellationToken);
            await client.SendAsync(message, cancellationToken);
        }
        finally
        {
            await client.DisconnectAsync(true, cancellationToken);
        }
    }
}
