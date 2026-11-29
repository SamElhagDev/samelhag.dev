using samelhag.dev.Data;

namespace samelhag.dev.Tests;

public class ProjectCatalogTests
{
    [Fact]
    public void Exactly_one_project_is_featured() =>
        Assert.Single(ProjectCatalog.All, p => p.Featured);

    [Fact]
    public void Slugs_are_unique() =>
        Assert.Equal(ProjectCatalog.All.Count, ProjectCatalog.All.Select(p => p.Slug).Distinct().Count());

    [Fact]
    public void Every_project_says_where_it_runs() =>
        Assert.All(ProjectCatalog.All, p => Assert.False(string.IsNullOrWhiteSpace(p.Status)));

    [Fact]
    public void Links_are_site_relative_or_https()
    {
        var links = ProjectCatalog.All.SelectMany(p => new[] { p.Primary, p.Secondary }).OfType<ProjectLink>();

        Assert.All(links, link =>
        {
            if (link.External)
            {
                Assert.StartsWith("https://", link.Href);
            }
            else
            {
                Assert.StartsWith("/", link.Href);
            }
        });
    }
}
