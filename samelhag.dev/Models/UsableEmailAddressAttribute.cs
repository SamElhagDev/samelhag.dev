using System.ComponentModel.DataAnnotations;
using MimeKit;

namespace samelhag.dev.Models;

/// <summary>An address the mail library can use. [EmailAddress] alone accepts almost anything with one @ in it.</summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class UsableEmailAddressAttribute() : ValidationAttribute("Invalid email address")
{
    private static readonly EmailAddressAttribute Basic = new();

    public override bool IsValid(object? value) =>
        value is null || (Basic.IsValid(value) && MailboxAddress.TryParse(value as string, out _));
}
