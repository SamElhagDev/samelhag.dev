using System.Globalization;
using Bunit;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Time.Testing;
using samelhag.dev.Components.Pages;
using samelhag.dev.Data;

namespace samelhag.dev.Tests;

/// <summary>The years-of-experience figure: how it is counted, and that the pages show the counted value.</summary>
public sealed class TenureTests : BunitContext
{
    [Theory]
    [InlineData("2026-06-30", 6)]
    [InlineData("2026-07-01", 7)]
    [InlineData("2019-01-01", 0)]
    public void Counts_whole_years_from_the_start(string today, int expected) =>
        Assert.Equal(expected, Tenure.YearsAsOf(Date(today), end: DateOnly.MaxValue));

    [Fact]
    public void Stops_counting_at_the_end_date() =>
        Assert.Equal(6, Tenure.YearsAsOf(Date("2030-01-01"), end: Date("2026-03-01")));

    [Theory]
    [InlineData("2026-12-29", "seven")]
    [InlineData("2039-07-01", "20")]
    public void Spells_out_small_numbers_for_running_text(string today, string expected) =>
        Assert.Equal(expected, Tenure.InWords(ClockAt(today)));

    [Fact]
    public void The_home_page_counts_up_to_the_current_figure()
    {
        Services.AddSingleton<TimeProvider>(ClockAt("2027-07-02"));

        var page = Render<Home>();

        // The number is in the markup, so it reads right without the script; screen readers get the still copy.
        var counter = page.Find("[data-count]");
        Assert.Equal("8", counter.GetAttribute("data-count"));
        Assert.Equal("8", counter.TextContent);
        Assert.Equal("true", counter.GetAttribute("aria-hidden"));
        Assert.Equal("8", page.Find(".ledger .visually-hidden").TextContent);
    }

    [Fact]
    public void The_about_page_uses_the_same_figure()
    {
        Services.AddSingleton<TimeProvider>(ClockAt("2027-07-02"));

        Assert.Contains("last eight years", Render<About>().Markup);
    }

    private static DateOnly Date(string value) => DateOnly.Parse(value, CultureInfo.InvariantCulture);

    private static FakeTimeProvider ClockAt(string day) =>
        new(new DateTimeOffset(Date(day), new TimeOnly(12, 0), TimeSpan.Zero));
}
