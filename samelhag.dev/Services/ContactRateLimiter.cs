namespace samelhag.dev.Services;

/// <summary>
/// Site-wide cap on contact emails. Every message goes out through one authenticated SMTP account,
/// so a flood from any number of visitors must not exhaust its sending quota or get it flagged.
/// The site sits behind a reverse proxy, so a per-IP limit would see one address for everyone;
/// a global sliding window protects the account regardless.
/// </summary>
public sealed class ContactRateLimiter(TimeProvider time, int maxPerWindow = 20, TimeSpan? window = null)
{
    private readonly TimeSpan _window = window ?? TimeSpan.FromHours(1);
    private readonly Queue<DateTimeOffset> _sent = new();
    private readonly Lock _lock = new();

    /// <summary>Reserves a send slot. Returns false when the window is full.</summary>
    public bool TryAcquire()
    {
        var now = time.GetUtcNow();
        lock (_lock)
        {
            while (_sent.Count > 0 && now - _sent.Peek() >= _window)
            {
                _sent.Dequeue();
            }

            if (_sent.Count >= maxPerWindow)
            {
                return false;
            }

            _sent.Enqueue(now);
            return true;
        }
    }
}
