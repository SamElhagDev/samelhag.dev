namespace samelhag.dev.Data;

/// <summary>Decorative artwork a featured project card can show beside its details.</summary>
public enum ProjectIllustration
{
    None,
    Airfoil,
}

/// <summary>A call to action on a project card.</summary>
public sealed record ProjectLink(string Label, string Href, bool External = false);

/// <summary>
/// A portfolio entry. To publish a project, add it to <see cref="ProjectCatalog.All"/>.
/// <paramref name="Status"/> says where it runs and whether the source is public, e.g. "Running in my home lab · public repository".
/// Leave <paramref name="Primary"/> null when there is nothing public to link to.
/// </summary>
public sealed record Project(
    string Slug,
    string Title,
    string Status,
    string Summary,
    IReadOnlyList<string> Metrics,
    IReadOnlyList<string> Tags,
    ProjectLink? Primary = null,
    ProjectLink? Secondary = null,
    bool Featured = false,
    ProjectIllustration Illustration = ProjectIllustration.None);

public static class ProjectCatalog
{
    public static readonly IReadOnlyList<Project> All =
    [
        new(
            Slug: "heat-transfer",
            Title: "NACA 0012 Airfoil Heat Transfer Simulation",
            Status: "Live on this site · source in this site's repository",
            Summary: "A transient finite-difference heat transfer solver, written from the governing PDE and rendered live in the browser.",
            Metrics: ["134,400 nodes", "120-panel potential flow", "Cl within 3%", "live"],
            Tags: [".NET 10", "Blazor Server", "Canvas API", "KaTeX", "CFD"],
            Primary: new("Read the case study", "/projects/heat-transfer"),
            Secondary: new("Launch simulation", "/heatsimulation"),
            Featured: true,
            Illustration: ProjectIllustration.Airfoil),

        new(
            Slug: "us-vote-map",
            Title: "US Vote Map",
            Status: "In progress · private repository · not deployed yet",
            Summary: "An election map that puts certified results and forecasts side by side for presidential, House, and Senate races. " +
                     "Results come from the MIT Election Data and Science Lab and FEC certified counts. Forecasts come from Sabato's Crystal Ball, " +
                     "270toWin's consensus map, and Kalshi market prices converted into race ratings. Each source has its own ingester, tested " +
                     "against saved fixtures, and every dataset records where it came from.",
            Metrics: ["Presidential, House, Senate", "5 data sources", "County-level presidential results", "119th Congress districts"],
            Tags: [".NET 10", "Blazor", "EF Core", "SQLite", "D3.js", "xUnit", "Playwright"]),

        new(
            Slug: "discord-admin-bot",
            Title: "Discord admin bot",
            Status: "Running in my home lab · public repository",
            Summary: "Moderation, security audits, and activity stats for a Discord server, plus two AI features built on Gemini. " +
                     "With !ask, an admin describes a task in plain English, reviews the generated plan with destructive steps flagged, " +
                     "and confirms before anything runs. Reacting to a message fact-checks it with web sources, and the check pulls in older " +
                     "server history through FTS5 keyword search and embeddings, so it can resolve references to earlier conversations.",
            Metrics: ["70 plain-English admin actions", "3-tier context retrieval", "Scheduled security audits"],
            Tags: ["Python", "discord.py", "SQLite FTS5", "Gemini API"],
            Primary: new("Source on GitHub", "https://github.com/SamElhagDev/DiscordServerAudit", External: true)),

        new(
            Slug: "discord-voice-database",
            Title: "Discord voice database",
            Status: "Running in my home lab · public repository",
            Summary: "Records Discord voice channels, but only for members who opt in, in one-minute segments per speaker. " +
                     "faster-whisper transcribes each segment in the background, so members can search what was said and then replay or " +
                     "download the clip. A per-user jitter buffer and Opus error correction keep people on bad connections intelligible, " +
                     "and it handles Discord's end-to-end encrypted voice.",
            Metrics: ["Opt-in recording", "Searchable transcripts", "7-day retention by default"],
            Tags: ["Python", "discord.py", "faster-whisper", "FFmpeg", "SQLite", "Docker"],
            Primary: new("Source on GitHub", "https://github.com/SamElhagDev/DiscordVoiceDatabase", External: true)),

        new(
            Slug: "discord-polls-bot",
            Title: "Discord polls bot",
            Status: "Running in my home lab · private repository",
            Summary: "Polls for Discord with single-choice, multi-choice, and ranked-choice voting. Ranked-choice polls are counted by " +
                     "instant runoff, and the results show each elimination round. Votes live in SQLite, so open polls survive a restart. " +
                     "The runoff code is what decides winners, so its unit tests cover every branch.",
            Metrics: ["Instant-runoff counting", "Round-by-round results", "2–25 options"],
            Tags: ["Python", "discord.py", "aiosqlite", "unittest"]),
    ];

    /// <summary>The project promoted on the home page and at the top of /projects.</summary>
    public static Project? Featured => All.FirstOrDefault(p => p.Featured);

    /// <summary>Everything except the featured project, for the projects grid.</summary>
    public static IEnumerable<Project> Others => All.Where(p => !p.Featured);
}
