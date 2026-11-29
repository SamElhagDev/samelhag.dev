using Microsoft.AspNetCore.Components.Routing;
using MudBlazor;

namespace samelhag.dev.Data;

/// <summary>
/// Every public page, in one list. The navigation menu, the Ctrl/⌘K command palette, and
/// /sitemap.xml are all built from it, and a test checks it against the routable components,
/// so adding a page means adding it here and nowhere else.
/// </summary>
public static class SitePages
{
    public static readonly IReadOnlyList<SitePage> All =
    [
        new("/", "Home", Icons.Material.Outlined.Home, InNavigation: true, Match: NavLinkMatch.All),
        new("/about", "About", Icons.Material.Outlined.Person, InNavigation: true),
        new("/interests", "Interests", Icons.Material.Outlined.Explore, InNavigation: true),
        new("/projects", "Projects", Icons.Material.Outlined.Folder, InNavigation: true),
        new("/contact", "Contact", Icons.Material.Outlined.Email, InNavigation: true),
        new("/projects/heat-transfer", "Heat Transfer Case Study", Icons.Material.Outlined.Air, Kind: "Project"),
        new("/heatsimulation", "Heat Transfer Simulation", Icons.Material.Outlined.PlayArrow, Kind: "Project"),
    ];

    /// <summary>The pages in the header menu and footer, in menu order.</summary>
    public static IEnumerable<SitePage> Navigation => All.Where(page => page.InNavigation);
}

/// <param name="Path">Route, as written in the page's <c>@page</c> directive.</param>
/// <param name="Title">Label in the menu and the command palette.</param>
/// <param name="Icon">MudBlazor SVG markup, shown in the command palette.</param>
/// <param name="Kind">Hint shown beside the entry in the command palette.</param>
/// <param name="Match">How the menu decides this page is the current one.</param>
public sealed record SitePage(
    string Path,
    string Title,
    string Icon,
    bool InNavigation = false,
    string Kind = "Page",
    NavLinkMatch Match = NavLinkMatch.Prefix);
