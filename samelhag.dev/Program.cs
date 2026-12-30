using MudBlazor.Services;
using samelhag.dev.Components;
using samelhag.dev.Data;
using samelhag.dev.Hosting;
using samelhag.dev.Services;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();
builder.Services.AddMudServices();
builder.Services.AddContactForm(builder.Configuration);
builder.Services.AddRazorComponents()
    .AddInteractiveServerComponents();

var app = builder.Build();

app.MapDefaultEndpoints();

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/error", createScopeForErrors: true);
    // The default HSTS value is 30 days. You may want to change this for production scenarios, see https://aka.ms/aspnetcore-hsts.
    app.UseHsts();
}

app.UseSecurityHeaders();
app.UseStatusCodePagesWithReExecute("/not-found", createScopeForStatusCodePages: true);
app.UseCanonicalHost();
app.UseHttpsRedirection();
app.UseAntiforgery();

app.MapStaticAssets();

// Built from SitePages (Data/Sitemap.cs) rather than kept as a static file.
app.MapGet("/sitemap.xml", () => Results.Text(Sitemap.Xml, "application/xml"))
    .AllowHeadRequests();
app.MapGet("/.well-known/security.txt", (TimeProvider time) => Results.Text(SecurityTxt.Text(time.GetUtcNow())))
    .AllowHeadRequests();

app.MapRazorComponents<App>()
    .AddInteractiveServerRenderMode()
    .AllowHeadRequests();

app.Run();

// Lets the integration tests (WebApplicationFactory<Program>) reference the entry point.
public partial class Program;
