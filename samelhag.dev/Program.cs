using MudBlazor.Services;
using samelhag.dev.Components;
using samelhag.dev.Services;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddMudServices();
builder.Services.Configure<EmailSettings>(options =>
{
    builder.Configuration.GetSection("EmailSettings").Bind(options);
    var smtp = builder.Configuration.GetSection("samelhagdevSMTP");
    if (smtp.Exists())
    {
        options.Username = smtp["Username"] ?? options.Username;
        options.Password = smtp["Password"] ?? options.Password;
    }
});
builder.Services.AddTransient<IEmailService, EmailService>();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton(sp => new ContactRateLimiter(sp.GetRequiredService<TimeProvider>()));

builder.AddServiceDefaults();

// Add services to the container.
builder.Services.AddRazorComponents()
    .AddInteractiveServerComponents();

var app = builder.Build();

app.MapDefaultEndpoints();

// Configure the HTTP request pipeline.
if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/error", createScopeForErrors: true);
    // The default HSTS value is 30 days. You may want to change this for production scenarios, see https://aka.ms/aspnetcore-hsts.
    app.UseHsts();
}
app.UseStatusCodePagesWithReExecute("/not-found", createScopeForStatusCodePages: true);
app.UseHttpsRedirection();

app.UseAntiforgery();

app.MapStaticAssets();
app.MapRazorComponents<App>()
    .AddInteractiveServerRenderMode()
    // Page endpoints accept only GET and POST by default, so HEAD (used by uptime monitors and link
    // checkers) got 405. Allow it; the server sends the GET headers without a body.
    .Add(endpoint =>
    {
        if (endpoint.Metadata.OfType<HttpMethodMetadata>().FirstOrDefault() is { } methods
            && !methods.HttpMethods.Contains(HttpMethods.Head))
        {
            endpoint.Metadata.Remove(methods);
            endpoint.Metadata.Add(new HttpMethodMetadata([.. methods.HttpMethods, HttpMethods.Head]));
        }
    });

app.Run();
