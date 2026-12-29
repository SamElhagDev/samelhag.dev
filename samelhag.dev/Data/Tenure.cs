using System.Globalization;

namespace samelhag.dev.Data;

/// <summary>Years of professional experience, in whole years from the start date. bytecraft.us counts the same way.</summary>
public static class Tenure
{
    public static readonly DateOnly Start = new(2019, 7, 1);

    /// <summary>
    /// Set when the role ends, so the published figure stops growing instead of overstating the
    /// experience. The copy on the About page then needs the past tense too.
    /// </summary>
    public static readonly DateOnly? End;

    private static readonly string[] Words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

    public static int Years(TimeProvider time) => YearsAsOf(DateOnly.FromDateTime(time.GetLocalNow().DateTime));

    public static int YearsAsOf(DateOnly today, DateOnly? end = null)
    {
        if ((end ?? End) is { } last && last < today)
        {
            today = last;
        }

        var years = today.Year - Start.Year;
        if (today < Start.AddYears(years))
        {
            years--;
        }

        return Math.Max(years, 0);
    }

    /// <summary>For running text: "seven", and numerals from 10 on.</summary>
    public static string InWords(TimeProvider time)
    {
        var years = Years(time);
        return years < Words.Length ? Words[years] : years.ToString(CultureInfo.InvariantCulture);
    }
}
