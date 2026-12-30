using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Time.Testing;
using MudBlazor;
using MudBlazor.Services;
using samelhag.dev.Components.Pages;
using samelhag.dev.Data;
using samelhag.dev.Models;
using samelhag.dev.Services;

namespace samelhag.dev.Tests;

/// <summary>The contact form's own checks: validation, decoy, timing, per-visit cooldown, and failures.</summary>
public sealed class ContactPageTests : BunitContext, IAsyncLifetime
{
    private const string Typed = "ada-typed-this@example.com";

    private readonly FakeTimeProvider _time = new();
    private readonly FakeEmailService _email = new();
    private readonly RecordingLoggerProvider _logs = new();

    public ContactPageTests()
    {
        JSInterop.Mode = JSRuntimeMode.Loose;
        Services.AddMudServices();
        Services.AddSingleton<TimeProvider>(_time);
        Services.AddSingleton<IEmailService>(_email);
        Services.AddSingleton<ILoggerFactory>(_ => new LoggerFactory([_logs]));
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
    }

    // The page's own log lines; the renderer's Debug-level framework logging is left out.
    private IEnumerable<LogEntry> ContactLogs => _logs.Entries.Where(entry => entry.Category == typeof(Contact).FullName);

    private IEnumerable<MudBlazor.Snackbar> Snackbars => Services.GetRequiredService<ISnackbar>().ShownSnackbars;

    // The five visible fields, in form order (MudBlazor also renders hidden div.mud-input-slot elements).
    private static IReadOnlyList<AngleSharp.Dom.IElement> Fields(IRenderedComponent<Contact> page) =>
        page.FindAll("input.mud-input-slot, textarea.mud-input-slot");

    private static async Task FillAsync(IRenderedComponent<Contact> page)
    {
        string[] values = ["Ada", "Lovelace", Typed, "Engines", "About the analytical one."];
        for (var i = 0; i < values.Length; i++)
        {
            // Re-query each time: every change re-renders the form.
            await Fields(page)[i].ChangeAsync(new ChangeEventArgs { Value = values[i] });
        }
    }

    private static Task SubmitAsync(IRenderedComponent<Contact> page) =>
        page.Find("button.contact-form__submit").ClickAsync(new MouseEventArgs());

    private async Task<IRenderedComponent<Contact>> RenderReadyFormAsync()
    {
        var page = Render<Contact>();
        _time.Advance(TimeSpan.FromSeconds(10));
        await FillAsync(page);
        return page;
    }

    [Fact]
    public void Lists_the_direct_contact_details()
    {
        var page = Render<Contact>();

        Assert.NotNull(page.Find($"a[href='mailto:{SiteInfo.Email}']"));
        foreach (var link in SiteInfo.Social)
        {
            var anchor = page.Find($"a[href='{link.Url}']");
            Assert.Equal("noopener noreferrer", anchor.GetAttribute("rel"));
            Assert.DoesNotContain("https://", anchor.TextContent);
        }
    }

    // The browser clicks a form's submit button on Enter, unless a disabled one comes first.
    [Theory]
    [InlineData(true, "submit")]
    [InlineData(false, "button")]
    public void Enter_can_submit_only_once_the_page_is_interactive(bool interactive, string type)
    {
        SetRendererInfo(new RendererInfo(interactive ? "Server" : "Static", interactive));

        Assert.Equal(type, Render<Contact>().Find("form button").GetAttribute("type"));
    }

    // Anything typed into the prerendered fields is lost when the circuit replaces them.
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void Fields_accept_typing_only_once_the_page_is_interactive(bool interactive)
    {
        SetRendererInfo(new RendererInfo(interactive ? "Server" : "Static", interactive));

        var fields = Fields(Render<Contact>());

        Assert.Equal(5, fields.Count);
        Assert.All(fields, field => Assert.Equal(!interactive, field.HasAttribute("disabled")));
    }

    [Fact]
    public async Task An_empty_form_is_not_sent()
    {
        var page = Render<Contact>();
        _time.Advance(TimeSpan.FromSeconds(10));

        await SubmitAsync(page);

        Assert.Empty(_email.Received);
        var snackbar = Assert.Single(Snackbars);
        Assert.Equal(Severity.Warning, snackbar.Severity);
        Assert.Contains("fix the errors", snackbar.Message);
        Assert.Contains("First name is required", page.Markup);
    }

    [Theory]
    [InlineData("not-an-address")]
    [InlineData("jane@example..com")]
    public async Task An_invalid_email_address_is_not_sent(string email)
    {
        var page = await RenderReadyFormAsync();
        await Fields(page)[2].ChangeAsync(new ChangeEventArgs { Value = email });

        await SubmitAsync(page);

        Assert.Empty(_email.Received);
        Assert.Contains("Invalid email address", page.Markup);
        // The third field is the email address.
        var focused = Assert.IsType<ElementReference>(JSInterop.VerifyFocusAsyncInvoke().Arguments[0]);
        Assert.Equal(page.FindComponents<MudInput<string>>()[2].Instance.ElementReference.Id, focused.Id);
    }

    [Fact]
    public async Task A_valid_form_is_sent_and_then_cleared()
    {
        var page = await RenderReadyFormAsync();

        await SubmitAsync(page);

        var model = Assert.Single(_email.Received);
        Assert.Equal("Ada", model.FirstName);
        Assert.Equal("Lovelace", model.LastName);
        Assert.Equal(Typed, model.Email);
        Assert.Equal("Engines", model.Subject);
        Assert.Equal("About the analytical one.", model.Message);

        var snackbar = Assert.Single(Snackbars);
        Assert.Equal(Severity.Success, snackbar.Severity);
        Assert.All(Fields(page), input => Assert.True(string.IsNullOrEmpty(input.GetAttribute("value"))));
    }

    [Fact]
    public async Task A_submission_faster_than_a_person_types_is_dropped()
    {
        var page = Render<Contact>();
        await FillAsync(page);
        _time.Advance(TimeSpan.FromSeconds(1));

        await SubmitAsync(page);

        Assert.Empty(_email.Received);
        Assert.Contains("a little fast", Assert.Single(Snackbars).Message);
        Assert.Contains(ContactLogs, entry => entry.Message.Contains("faster than a human", StringComparison.Ordinal));
    }

    [Fact]
    public async Task A_filled_decoy_is_dropped_but_looks_sent()
    {
        var page = await RenderReadyFormAsync();
        await page.Find("#contact-website").ChangeAsync(new ChangeEventArgs { Value = "https://spam.example" });

        await SubmitAsync(page);

        Assert.Empty(_email.Received);
        Assert.Equal(Severity.Success, Assert.Single(Snackbars).Severity);
        Assert.Contains(ContactLogs, entry => entry.Message.Contains("decoy", StringComparison.Ordinal));
        Assert.Equal(string.Empty, page.Find("#contact-website").GetAttribute("value") ?? string.Empty);
    }

    [Fact]
    public async Task A_second_message_waits_for_the_cooldown()
    {
        var page = await RenderReadyFormAsync();
        await SubmitAsync(page);

        _time.Advance(TimeSpan.FromSeconds(10));
        await FillAsync(page);
        await SubmitAsync(page);

        Assert.Single(_email.Received);
        Assert.Contains("wait a little", Snackbars.Last().Message);

        _time.Advance(TimeSpan.FromSeconds(30));
        await SubmitAsync(page);

        Assert.Equal(2, _email.Received.Count);
    }

    [Fact]
    public async Task A_visit_sends_at_most_three_messages()
    {
        var page = Render<Contact>();
        for (var i = 0; i < 4; i++)
        {
            _time.Advance(TimeSpan.FromMinutes(1));
            await FillAsync(page);
            await SubmitAsync(page);
        }

        Assert.Equal(3, _email.Received.Count);
        Assert.Contains("wait a little", Snackbars.Last().Message);
    }

    [Fact]
    public async Task A_full_site_wide_window_asks_the_visitor_to_retry_and_keeps_the_message()
    {
        _email.Result = ContactSendResult.RateLimited;
        var page = await RenderReadyFormAsync();

        await SubmitAsync(page);

        Assert.Contains("busy right now", Assert.Single(Snackbars).Message);
        Assert.Equal("Ada", Fields(page)[0].GetAttribute("value"));

        // A rate-limited attempt doesn't count against the visit, so the retry goes straight through.
        _email.Result = ContactSendResult.Sent;
        await SubmitAsync(page);
        Assert.Equal(1, _email.RateLimitedAttempts);
        Assert.Single(_email.Received);
    }

    [Fact]
    public async Task A_send_failure_is_reported_and_logged_without_the_visitors_details()
    {
        _email.Failure = new InvalidOperationException("SMTP down");
        var page = await RenderReadyFormAsync();

        await SubmitAsync(page);

        var snackbar = Assert.Single(Snackbars);
        Assert.Equal(Severity.Error, snackbar.Severity);
        var entry = Assert.Single(ContactLogs, entry => entry.Level == LogLevel.Error);
        Assert.IsType<InvalidOperationException>(entry.Exception);
        Assert.All(ContactLogs, logged => Assert.DoesNotContain(Typed, logged.Message));
        Assert.Null(page.Find("button.contact-form__submit").GetAttribute("disabled"));
    }

    [Fact]
    public async Task The_button_is_disabled_while_a_message_is_sending()
    {
        var pending = new TaskCompletionSource<ContactSendResult>();
        _email.Pending = pending.Task;
        var page = await RenderReadyFormAsync();

        // Not awaited yet: the handler is parked on the pending send.
        var submitting = SubmitAsync(page);

        var button = page.Find("button.contact-form__submit");
        Assert.NotNull(button.GetAttribute("disabled"));
        Assert.Contains("Sending", button.TextContent);

        pending.SetResult(ContactSendResult.Sent);
        await submitting;

        var done = page.Find("button.contact-form__submit");
        Assert.Null(done.GetAttribute("disabled"));
        Assert.Contains("Send message", done.TextContent);
    }

    [Fact]
    public async Task A_double_click_sends_one_message()
    {
        var pending = new TaskCompletionSource<ContactSendResult>();
        _email.Pending = pending.Task;
        var page = await RenderReadyFormAsync();

        // The same element twice, as when both clicks leave the browser before it hears the button is disabled.
        var button = page.Find("button.contact-form__submit");
        var first = button.ClickAsync(new MouseEventArgs());
        var second = button.ClickAsync(new MouseEventArgs());
        pending.SetResult(ContactSendResult.Sent);
        await Task.WhenAll(first, second);

        Assert.Equal(1, _email.Calls);
    }

    ValueTask IAsyncLifetime.InitializeAsync() => ValueTask.CompletedTask;

    // MudBlazor's services are async-disposable only, which xUnit's synchronous Dispose can't handle.
    async ValueTask IAsyncDisposable.DisposeAsync() => await DisposeAsync();

    private sealed class FakeEmailService : IEmailService
    {
        public List<ContactFormModel> Received { get; } = [];

        public ContactSendResult Result { get; set; } = ContactSendResult.Sent;

        public Exception? Failure { get; set; }

        public Task<ContactSendResult>? Pending { get; set; }

        public int RateLimitedAttempts { get; private set; }

        public int Calls { get; private set; }

        public Task<ContactSendResult> SendContactEmailAsync(ContactFormModel model)
        {
            Calls++;
            if (Failure is not null)
            {
                return Task.FromException<ContactSendResult>(Failure);
            }

            if (Pending is not null)
            {
                return Pending;
            }

            if (Result == ContactSendResult.RateLimited)
            {
                RateLimitedAttempts++;
                return Task.FromResult(Result);
            }

            // A copy: the page replaces its model after a send, so keep what was actually submitted.
            Received.Add(new ContactFormModel
            {
                FirstName = model.FirstName,
                LastName = model.LastName,
                Email = model.Email,
                Subject = model.Subject,
                Message = model.Message,
            });
            return Task.FromResult(Result);
        }
    }
}
