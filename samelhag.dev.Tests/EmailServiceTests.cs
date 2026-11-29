using System.ComponentModel.DataAnnotations;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using MimeKit;
using samelhag.dev.Models;
using samelhag.dev.Services;

namespace samelhag.dev.Tests;

public class EmailServiceTests
{
    private readonly RecordingSender _sender = new();

    private static readonly EmailSettings Settings = new()
    {
        SenderEmail = "form@example.com",
        SenderName = "Contact Form",
        RecipientEmail = "owner@example.com",
    };

    private EmailService CreateService(int maxPerWindow = 10) => new(
        Options.Create(Settings),
        new ContactRateLimiter(new FakeTimeProvider(), maxPerWindow),
        _sender,
        NullLogger<EmailService>.Instance);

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
