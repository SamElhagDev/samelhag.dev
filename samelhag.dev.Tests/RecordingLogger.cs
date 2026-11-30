using System.Collections.Concurrent;
using Microsoft.Extensions.Logging;

namespace samelhag.dev.Tests;

/// <summary>A log entry as it would be written: category, level, rendered message, and any exception.</summary>
public sealed record LogEntry(string Category, LogLevel Level, string Message, Exception? Exception);

/// <summary>Collects every log line at every level, so tests can check what is (and isn't) logged.</summary>
public sealed class RecordingLoggerProvider : ILoggerProvider
{
    private readonly ConcurrentQueue<LogEntry> _entries = new();

    public IReadOnlyList<LogEntry> Entries => [.. _entries];

    public ILogger CreateLogger(string categoryName) => new RecordingLogger(categoryName, _entries);

    public ILogger<T> CreateLogger<T>() => new RecordingLogger<T>(_entries);

    public void Dispose()
    {
    }

    private sealed class RecordingLogger<T>(ConcurrentQueue<LogEntry> entries)
        : RecordingLogger(typeof(T).FullName ?? typeof(T).Name, entries), ILogger<T>;

    private class RecordingLogger(string category, ConcurrentQueue<LogEntry> entries) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter) =>
            entries.Enqueue(new LogEntry(category, logLevel, formatter(state, exception), exception));
    }
}
