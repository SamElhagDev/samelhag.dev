using System.ComponentModel.DataAnnotations;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using MimeKit;
using samelhag.dev.Models;
using samelhag.dev.Services;

namespace samelhag.dev.Tests;

public sealed class EmailServiceTests : IDisposable
{
    private readonly RecordingSender _sender = new();
    private readonly FakeTimeProvider _time = new();
    private readonly RecordingLoggerProvider _logs = new();

    private static readonly EmailSettings Settings = new()
    {
        SenderEmail = "form@example.com",
        SenderName = "Contact Form",
        RecipientEmail = "owner@example.com",
    };

    private EmailService CreateService(int maxPerWindow = 10) => new(
        Options.Create(Settings),
        new ContactRateLimiter(_time, maxPerWindow),
        _sender,
        _time,
        _logs.CreateLogger<EmailService>());

    private static ContactFormModel ValidModel() => new()
    {
        FirstName = "Ada",
        LastName = "Lovelace",
        Email = "ada@example.com",
        Subject = "Engines",
        Message = "About the analytical one.",
    };

    [Fact]
    public async Task Sends_a_message_addressed_to_the_owner_with_reply_to_the_visitor()
    {
        var result = await CreateService().SendContactEmailAsync(ValidModel());

        Assert.Equal(ContactSendResult.Sent, result);
        var message = Assert.Single(_sender.Sent);
        Assert.Equal("owner@example.com", Assert.Single(message.To.Mailboxes).Address);
        Assert.Equal("form@example.com", Assert.Single(message.From.Mailboxes).Address);
        Assert.Equal("ada@example.com", Assert.Single(message.ReplyTo.Mailboxes).Address);
        Assert.Equal("Contact Form: Engines", message.Subject);
        Assert.Contains("Name: Ada Lovelace", message.TextBody);
        Assert.Contains("About the analytical one.", message.TextBody);
    }

    [Fact]
    public async Task Gives_up_on_a_mail_server_that_stalls()
    {
        var service = new EmailService(Options.Create(Settings), new ContactRateLimiter(_time), new StalledSender(), _time,
            _logs.CreateLogger<EmailService>());

        var send = service.SendContactEmailAsync(ValidModel());
        _time.Advance(TimeSpan.FromSeconds(29));
        Assert.False(send.IsCompleted);
        _time.Advance(TimeSpan.FromSeconds(1));

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => send);
    }

    private sealed class StalledSender : IMailSender
    {
        public Task SendAsync(MimeMessage message, CancellationToken cancellationToken = default) =>
            Task.Delay(Timeout.Infinite, cancellationToken);
    }

    // A display name can carry encoded line breaks past the address check, so only the address is used.
    [Theory]
    [InlineData("Ada <ada@example.com>")]
    [InlineData("=?utf-8?q?Ada=0D=0ABcc=3A_someone?= <ada@example.com>")]
    public async Task Reply_to_keeps_only_the_address(string email)
    {
        var model = ValidModel();
        model.Email = email;

        await CreateService().SendContactEmailAsync(model);

        var replyTo = Assert.Single(Assert.Single(_sender.Sent).ReplyTo.Mailboxes);
        Assert.Equal("ada@example.com", replyTo.Address);
        Assert.True(string.IsNullOrEmpty(replyTo.Name), "The display name should be dropped.");
    }

    [Theory]
    [InlineData(nameof(ContactFormModel.Email), "not-an-address")]
    [InlineData(nameof(ContactFormModel.FirstName), "")]
    [InlineData(nameof(ContactFormModel.Message), "")]
    public async Task Rejects_invalid_input_without_sending(string property, string value)
    {
        var model = ValidModel();
        typeof(ContactFormModel).GetProperty(property)!.SetValue(model, value);

        await Assert.ThrowsAsync<ValidationException>(() => CreateService().SendContactEmailAsync(model));
        Assert.Empty(_sender.Sent);
    }

    // These pass [EmailAddress], but MimeKit can't parse them.
    [Theory]
    [InlineData("jane@example.com,")]
    [InlineData("jane@example..com")]
    [InlineData("jane.@example.com")]
    [InlineData("jane doe@example.com")]
    public async Task An_unusable_address_is_rejected_without_using_a_rate_limit_slot(string email)
    {
        var service = CreateService(maxPerWindow: 1);
        var model = ValidModel();
        model.Email = email;

        await Assert.ThrowsAsync<ValidationException>(() => service.SendContactEmailAsync(model));

        Assert.Equal(ContactSendResult.Sent, await service.SendContactEmailAsync(ValidModel()));
    }

    [Fact]
    public async Task Rejects_oversized_messages_that_skip_the_form()
    {
        var model = ValidModel();
        model.Message = new string('x', 10_001);

        await Assert.ThrowsAsync<ValidationException>(() => CreateService().SendContactEmailAsync(model));
        Assert.Empty(_sender.Sent);
    }

    [Fact]
    public async Task Returns_rate_limited_once_the_window_is_full()
    {
        var service = CreateService(maxPerWindow: 1);

        Assert.Equal(ContactSendResult.Sent, await service.SendContactEmailAsync(ValidModel()));
        Assert.Equal(ContactSendResult.RateLimited, await service.SendContactEmailAsync(ValidModel()));
        Assert.Single(_sender.Sent);
    }

    [Fact]
    public async Task Validation_errors_do_not_echo_the_submitted_values()
    {
        var model = ValidModel();
        model.Email = "secret-value-not-an-address";

        var error = await Assert.ThrowsAsync<ValidationException>(() => CreateService().SendContactEmailAsync(model));
        Assert.DoesNotContain("secret-value", error.Message);
    }

    [Fact]
    public async Task Logs_each_outcome_without_anything_the_visitor_typed()
    {
        var service = CreateService(maxPerWindow: 1);

        await service.SendContactEmailAsync(ValidModel());
        await service.SendContactEmailAsync(ValidModel());

        Assert.Collection(_logs.Entries,
            sent => Assert.Equal(LogLevel.Information, sent.Level),
            limited => Assert.Equal(LogLevel.Warning, limited.Level));
        Assert.All(_logs.Entries, entry =>
        {
            Assert.DoesNotContain("ada@example.com", entry.Message);
            Assert.DoesNotContain("Lovelace", entry.Message);
            Assert.DoesNotContain("analytical", entry.Message);
        });
    }

    public void Dispose() => _logs.Dispose();

    private sealed class RecordingSender : IMailSender
    {
        public List<MimeMessage> Sent { get; } = [];

        public Task SendAsync(MimeMessage message, CancellationToken cancellationToken = default)
        {
            Sent.Add(message);
            return Task.CompletedTask;
        }
    }
}
