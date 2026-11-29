using System.Xml.Linq;

namespace samelhag.dev.Data;

/// <summary>/sitemap.xml, generated from <see cref="SitePages"/> so it cannot fall behind the site.</summary>
public static class Sitemap
{
    private static readonly XNamespace Ns = "http://www.sitemaps.org/schemas/sitemap/0.9";

    public static readonly string Xml = """<?xml version="1.0" encoding="UTF-8"?>""" + "\n" +
        new XElement(Ns + "urlset",
            SitePages.All.Select(page => new XElement(Ns + "url",
                new XElement(Ns + "loc", SiteInfo.BaseUrl + page.Path))));
}
