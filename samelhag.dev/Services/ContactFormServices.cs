namespace samelhag.dev.Services;

public static class ContactFormServices
{
    /// <summary>
    /// Registers the contact form's email pipeline. Settings come from the EmailSettings section, with
    /// the SMTP credentials from samelhagdevSMTP (user secrets locally, environment variables in
    /// production). The non-secret settings are checked at startup, so a bad deploy fails its smoke
    /// test instead of the first real message; the credentials are not, because the site is meant to
    /// run without them.
    /// </summary>
    public static IServiceCollection AddContactForm(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<EmailSettings>()
            .Bind(configuration.GetSection("EmailSettings"))
            .Configure(options =>
            {
                var smtp = configuration.GetSection("samelhagdevSMTP");
                options.Username = smtp["Username"] ?? options.Username;
                options.Password = smtp["Password"] ?? options.Password;
            })
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddSingleton(TimeProvider.System);
        services.AddSingleton(sp => new ContactRateLimiter(sp.GetRequiredService<TimeProvider>()));
        services.AddTransient<IMailSender, SmtpMailSender>();
        services.AddTransient<IEmailService, EmailService>();
        return services;
    }
}
