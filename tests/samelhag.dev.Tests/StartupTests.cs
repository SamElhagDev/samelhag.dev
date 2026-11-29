using Microsoft.Extensions.Options;

namespace samelhag.dev.Tests;

public class StartupTests
{
    [Theory]
    [InlineData("EmailSettings:Host", "")]
    [InlineData("EmailSettings:RecipientEmail", "")]
    [InlineData("EmailSettings:SenderEmail", "not-an-address")]
    [InlineData("EmailSettings:Port", "0")]
    public void Refuses_to_start_with_broken_email_settings(string key, string value)
    {
        using var factory = new SiteFactory().WithWebHostBuilder(builder => builder.UseSetting(key, value));

        Assert.Throws<OptionsValidationException>(() => factory.CreateClient());
    }

    [Fact]
    public void Starts_without_smtp_credentials()
    {
        using var factory = new SiteFactory().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("samelhagdevSMTP:Username", "");
            builder.UseSetting("samelhagdevSMTP:Password", "");
        });

        factory.CreateClient().Dispose();
    }
}
