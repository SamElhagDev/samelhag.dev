using System.Reflection;
using System.Text.Json;
using System.Xml.Linq;
using Microsoft.AspNetCore.Components;
using samelhag.dev.Data;

namespace samelhag.dev.Tests;

/// <summary>SitePages is the one list of pages; these keep it honest against the code.</summary>
public class SitePagesTests
{
    // Routable but deliberately unlisted: they are noindex and never linked to.
    private static readonly string[] Unlisted = ["/not-found", "/error"];

    private static IEnumerable<string> RoutableComponents() =>
        typeof(SitePages).Assembly.GetTypes()
            .SelectMany(type => type.GetCustomAttributes<RouteAttribute>())
            .Select(route => route.Template)
            .Except(Unlisted);

    [Fact]
    public void Lists_exactly_the_routable_pages() =>
        Assert.Equal(RoutableComponents().Order(), SitePages.All.Select(page => page.Path).Order());

    [Fact]
    public void Paths_are_unique() =>
        Assert.Equal(SitePages.All.Count, SitePages.All.Select(page => page.Path).Distinct().Count());

    [Fact]
    public void Project_cards_only_link_to_listed_pages()
    {
        var internalLinks = ProjectCatalog.All
            .SelectMany(project => new[] { project.Primary, project.Secondary })
            .OfType<ProjectLink>()
            .Where(link => !link.External)
            .Select(link => link.Href);

        Assert.All(internalLinks, href => Assert.Contains(SitePages.All, page => page.Path == href));
    }

    [Fact]
    public void Sitemap_lists_every_page_on_the_production_origin()
    {
        var sitemap = XDocument.Parse(Sitemap.Xml);
        var locs = sitemap.Descendants().Where(e => e.Name.LocalName == "loc").Select(e => e.Value);

        Assert.Equal(SitePages.All.Select(page => SiteInfo.BaseUrl + page.Path), locs);
    }

    [Fact]
    public void Command_palette_has_every_page_every_social_link_and_the_email()
    {
        var entries = JsonSerializer.Deserialize<CommandPaletteEntry[]>(CommandPalette.Json, JsonSerializerOptions.Web)!;

        Assert.All(SitePages.All, page => Assert.Contains(entries, e => e.Type == "nav" && e.Value == page.Path));
        Assert.All(SiteInfo.Social, link => Assert.Contains(entries, e => e.Type == "external" && e.Value == link.Url));
        Assert.Contains(entries, e => e.Type == "copy" && e.Value == SiteInfo.Email);
        Assert.All(entries, e => Assert.False(string.IsNullOrWhiteSpace(e.Icon)));
    }

    [Fact]
    public void Command_palette_json_cannot_close_its_script_element() =>
        Assert.DoesNotContain("<", CommandPalette.Json);
}
