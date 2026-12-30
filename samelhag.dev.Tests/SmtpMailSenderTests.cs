using System.Net;
using System.Net.Sockets;
using System.Text;
using Microsoft.Extensions.Options;
using MimeKit;
using samelhag.dev.Services;

namespace samelhag.dev.Tests;

public class SmtpMailSenderTests
{
    private static SmtpMailSender CreateSender(int port) => new(Options.Create(new EmailSettings
    {
        Host = "127.0.0.1",
        Port = port,
        SenderEmail = "form@example.com",
        RecipientEmail = "owner@example.com",
        Username = "user",
        Password = "password",
    }));

    private static MimeMessage Message()
    {
        var message = new MimeMessage();
        message.From.Add(MailboxAddress.Parse("form@example.com"));
        message.To.Add(MailboxAddress.Parse("owner@example.com"));
        message.Subject = "Test";
        message.Body = new TextPart("plain") { Text = "Body" };
        return message;
    }

    [Fact]
    public async Task Refuses_to_send_over_a_server_without_STARTTLS()
    {
        // A server that greets and answers EHLO but never offers STARTTLS: the credentials and the
        // message must not go over the plain connection.
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        var commands = new List<string>();

        var server = Task.Run(async () =>
        {
            using var client = await listener.AcceptTcpClientAsync(TestContext.Current.CancellationToken);
            using var stream = client.GetStream();
            using var reader = new StreamReader(stream, Encoding.ASCII);
            await using var writer = new StreamWriter(stream, Encoding.ASCII) { NewLine = "\r\n", AutoFlush = true };

            await writer.WriteLineAsync("220 fake.example ESMTP");
            while (await reader.ReadLineAsync(TestContext.Current.CancellationToken) is { } line)
            {
                commands.Add(line);
                if (line.StartsWith("EHLO", StringComparison.OrdinalIgnoreCase))
                {
                    await writer.WriteLineAsync("250-fake.example");
                    await writer.WriteLineAsync("250 8BITMIME");
                }
                else if (line.StartsWith("QUIT", StringComparison.OrdinalIgnoreCase))
                {
                    await writer.WriteLineAsync("221 bye");
                    break;
                }
                else
                {
                    await writer.WriteLineAsync("502 not implemented");
                }
            }
        }, TestContext.Current.CancellationToken);

        await Assert.ThrowsAsync<NotSupportedException>(() => CreateSender(port).SendAsync(Message(), TestContext.Current.CancellationToken));

        await server.WaitAsync(TimeSpan.FromSeconds(10), TestContext.Current.CancellationToken);
        Assert.Contains(commands, command => command.StartsWith("EHLO", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(commands, command => command.StartsWith("AUTH", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(commands, command => command.StartsWith("MAIL", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Fails_when_the_server_cannot_be_reached()
    {
        // Grab a free port, then close it so nothing is listening there.
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();

        await Assert.ThrowsAsync<SocketException>(() => CreateSender(port).SendAsync(Message(), TestContext.Current.CancellationToken));
    }
}
