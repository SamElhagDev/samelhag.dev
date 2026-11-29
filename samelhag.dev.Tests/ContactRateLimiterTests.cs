using Microsoft.Extensions.Time.Testing;
using samelhag.dev.Services;

namespace samelhag.dev.Tests;

public class ContactRateLimiterTests
{
    [Fact]
    public void Allows_sends_up_to_the_cap_then_refuses()
    {
        var limiter = new ContactRateLimiter(new FakeTimeProvider(), maxPerWindow: 3, window: TimeSpan.FromHours(1));

        Assert.True(limiter.TryAcquire());
        Assert.True(limiter.TryAcquire());
        Assert.True(limiter.TryAcquire());
        Assert.False(limiter.TryAcquire());
    }

    [Fact]
    public void Frees_slots_as_the_window_slides()
    {
        var time = new FakeTimeProvider();
        var limiter = new ContactRateLimiter(time, maxPerWindow: 2, window: TimeSpan.FromHours(1));

        Assert.True(limiter.TryAcquire());
        time.Advance(TimeSpan.FromMinutes(30));
        Assert.True(limiter.TryAcquire());
        Assert.False(limiter.TryAcquire());

        // The first send leaves the window; the second (30 minutes later) is still in it.
        time.Advance(TimeSpan.FromMinutes(30));
        Assert.True(limiter.TryAcquire());
        Assert.False(limiter.TryAcquire());
    }

    [Fact]
    public void Refused_attempts_do_not_use_up_future_slots()
    {
        var time = new FakeTimeProvider();
        var limiter = new ContactRateLimiter(time, maxPerWindow: 1, window: TimeSpan.FromMinutes(10));

        Assert.True(limiter.TryAcquire());
        for (var i = 0; i < 50; i++)
        {
            Assert.False(limiter.TryAcquire());
        }

        time.Advance(TimeSpan.FromMinutes(10));
        Assert.True(limiter.TryAcquire());
    }
}
