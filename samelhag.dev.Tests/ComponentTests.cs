using System.Diagnostics;
using Bunit;
using Microsoft.AspNetCore.Http;
using MudBlazor;
using samelhag.dev.Components.Pages;
using samelhag.dev.Components.Shared;

namespace samelhag.dev.Tests;

/// <summary>Branches of shared components and the error page that the page-level tests don't reach.</summary>
public sealed class ComponentTests : BunitContext
{
    [Fact]
    public void A_decorative_icon_is_hidden_from_assistive_tech()
    {
        var icon = Render<Icon>(p => p.Add(c => c.Svg, Icons.Material.Outlined.Send));

        var svg = icon.Find("svg");
        Assert.Equal("true", svg.GetAttribute("aria-hidden"));
        Assert.Null(svg.GetAttribute("role"));
        Assert.Empty(icon.FindAll("title"));
    }

    [Fact]
    public void A_titled_icon_is_announced_as_an_image()
    {
        var icon = Render<Icon>(p => p
            .Add(c => c.Svg, Icons.Material.Outlined.Send)
            .Add(c => c.Title, "Send")
            .Add(c => c.Class, "icon--large"));

        var svg = icon.Find("svg");
        Assert.Null(svg.GetAttribute("aria-hidden"));
        Assert.Equal("img", svg.GetAttribute("role"));
        Assert.Contains("icon--large", svg.ClassList);
        Assert.Equal("Send", icon.Find("title").TextContent);
    }

    [Fact]
    public void The_error_page_shows_the_request_id()
    {
        Activity.Current = null;
        var context = new DefaultHttpContext { TraceIdentifier = "trace-123" };

        var page = Render<Error>(p => p.AddCascadingValue<HttpContext>(context));

        Assert.Equal("trace-123", page.Find("code").TextContent);
        Assert.NotNull(page.Find("a[href='/']"));
    }

    [Fact]
    public void The_error_page_prefers_the_current_activity_id()
    {
        using var activity = new Activity("test").Start();
        var context = new DefaultHttpContext { TraceIdentifier = "trace-123" };

        var page = Render<Error>(p => p.AddCascadingValue<HttpContext>(context));

        Assert.Equal(activity.Id, page.Find("code").TextContent);
    }

    [Fact]
    public void The_error_page_leaves_out_the_request_id_when_there_is_none()
    {
        Activity.Current = null;

        var page = Render<Error>();

        Assert.Empty(page.FindAll("code"));
        Assert.Contains("Something went wrong", page.Markup);
    }
}
