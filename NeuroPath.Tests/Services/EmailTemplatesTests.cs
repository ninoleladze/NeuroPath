using NeuroPath.Core.Services;

namespace NeuroPath.Tests.Services;

public class EmailTemplatesTests
{
    [Fact]
    public void Verification_ContainsEncodedNameAndLink_InHtmlAndText()
    {
        var url = "https://app.example/auth/verify-email?token=a%2Bb&x=1";
        var mail = EmailTemplates.Verification("<Nino>", url);

        Assert.Equal("Verify your NeuroPath email", mail.Subject);
        Assert.Contains("&lt;Nino&gt;", mail.Html);
        Assert.DoesNotContain("<Nino>", mail.Html);
        Assert.Contains("href=\"https://app.example/auth/verify-email?token=a%2Bb&amp;x=1\"", mail.Html);
        Assert.Contains(url, mail.Text);
        Assert.StartsWith("<!DOCTYPE html>", mail.Html);
    }

    [Fact]
    public void PasswordReset_MentionsExpiry()
    {
        var mail = EmailTemplates.PasswordReset("Nino", "https://app.example/auth/reset-password?token=t");

        Assert.Contains("1 hour", mail.Html);
        Assert.Contains("1 hour", mail.Text);
        Assert.Contains("reset-password?token=t", mail.Text);
    }

    [Fact]
    public void Welcome_ListsFeaturesAndLinksToDashboard()
    {
        var mail = EmailTemplates.Welcome("Nino", "https://app.example/dashboard");

        Assert.Contains("Brain games", mail.Html);
        Assert.Contains("- Brain games:", mail.Text);
        Assert.Contains("https://app.example/dashboard", mail.Html);
    }
}
