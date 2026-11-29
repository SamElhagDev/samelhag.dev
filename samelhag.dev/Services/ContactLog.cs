namespace samelhag.dev.Services;

/// <summary>
/// Every log line the contact form writes, generated at compile time. None of them include
/// anything the visitor typed, so no visitor's email address ends up in the logs.
/// </summary>
internal static partial class ContactLog
{
    [LoggerMessage(Level = LogLevel.Warning, Message = "Contact form submission dropped: decoy field was populated.")]
    public static partial void DecoyFilled(ILogger logger);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Contact form submission dropped: submitted faster than a human can type.")]
    public static partial void SubmittedTooFast(ILogger logger);

    [LoggerMessage(Level = LogLevel.Error, Message = "Failed to send contact email.")]
    public static partial void SendFailed(ILogger logger, Exception exception);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Contact email not sent: site-wide send window is full.")]
    public static partial void RateLimited(ILogger logger);

    [LoggerMessage(Level = LogLevel.Information, Message = "Contact email sent successfully.")]
    public static partial void Sent(ILogger logger);
}
