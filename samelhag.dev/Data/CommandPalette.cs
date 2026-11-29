using System.Text.Json;
using MudBlazor;

namespace samelhag.dev.Data;

/// <summary>
/// The Ctrl/⌘K palette's entries, built from <see cref="SitePages"/> and <see cref="SiteInfo"/>.
/// App.razor writes them into every page as a JSON data block that command-palette.js reads,
/// so the palette never keeps its own copy of the site's links.
/// </summary>
public static class CommandPalette
{
    public const string ElementId = "command-palette-data";

    public static IEnumerable<CommandPaletteEntry> Entries =>
        SitePages.All.Select(page => new CommandPaletteEntry(page.Title, "nav", page.Path, page.Kind, page.Icon))
            .Concat(SiteInfo.Social.Select(link => new CommandPaletteEntry(link.Label, "external", link.Url, "External", link.Icon)))
            .Append(new CommandPaletteEntry("Copy email address", "copy", SiteInfo.Email, "Utility", Icons.Material.Outlined.AlternateEmail));

    /// <summary>
    /// Serialized once. The default encoder escapes &lt;, &gt; and &amp;, so the icon markup
    /// cannot close the surrounding &lt;script&gt; element.
    /// </summary>
    public static readonly string Json = JsonSerializer.Serialize(Entries, JsonSerializerOptions.Web);
}

/// <param name="Type">"nav" (same-site link), "external" (new tab), or "copy" (clipboard).</param>
/// <param name="Icon">Inner SVG markup for a 24×24 viewBox.</param>
public sealed record CommandPaletteEntry(string Label, string Type, string Value, string Hint, string Icon);
