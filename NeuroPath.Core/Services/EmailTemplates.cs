using System.Net;
using System.Text;

namespace NeuroPath.Core.Services;

/// <summary>A rendered e-mail: subject, HTML body and a plain-text alternative.</summary>
public sealed record EmailContent(string Subject, string Html, string Text);

/// <summary>
/// Branded NeuroPath e-mails. The markup is table-based with inline styles, because most
/// mail clients (Gmail, Outlook) ignore &lt;style&gt; blocks, flexbox and CSS variables.
/// </summary>
public static class EmailTemplates
{
    private const string Brand = "#15803d";
    private const string BrandDark = "#166534";
    private const string Ink = "#0c0d0c";
    private const string Muted = "#6b6d68";
    private const string Page = "#f4f4f2";
    private const string Line = "#e7e6e2";
    private const string Mono = "ui-monospace,'SF Mono',Menlo,Consolas,monospace";
    private const string Font = "'Inter','Segoe UI',Roboto,Helvetica,Arial,sans-serif";

    public static EmailContent Verification(string firstName, string verifyUrl) => Build(
        subject: "Verify your NeuroPath email",
        preheader: "One click and your brain-training account is ready.",
        heading: $"Welcome aboard, {firstName}!",
        paragraphs: new[]
        {
            "Thanks for signing up for NeuroPath. Please confirm that this is your e-mail address so we can activate your account.",
        },
        button: ("Verify my email", verifyUrl, Brand),
        note: "This link is valid for 24 hours. If you didn't create a NeuroPath account, you can safely ignore this e-mail.",
        features: null);

    public static EmailContent PasswordReset(string firstName, string resetUrl) => Build(
        subject: "Reset your NeuroPath password",
        preheader: "Use this link to choose a new password. It expires in 1 hour.",
        heading: $"Hi {firstName}, let's get you back in",
        paragraphs: new[]
        {
            "We received a request to reset the password for your NeuroPath account. Click the button below to choose a new one.",
        },
        button: ("Choose a new password", resetUrl, Brand),
        note: "This link is valid for 1 hour and can be used once. If you didn't ask for a reset, ignore this e-mail — your password stays the same. Resetting signs you out on every device.",
        features: null);

    public static EmailContent AlreadyVerified(string firstName, string loginUrl, string resetUrl) => Build(
        subject: "Your NeuroPath account is already verified",
        preheader: "No new link needed: just log in.",
        heading: $"Hi {firstName}, you're already verified",
        paragraphs: new[]
        {
            "Someone (probably you) asked for a new verification link, but this e-mail address is already verified. There is nothing more to confirm: you can log in right away.",
            $"Forgot your password? Choose a new one at {resetUrl}. If you signed up with Google, use \"Continue with Google\" on the login page.",
        },
        button: ("Log in", loginUrl, Brand),
        note: "If you didn't ask for this, you can ignore this e-mail. Nothing has changed on your account.",
        features: null);

    public static EmailContent Welcome(string firstName, string dashboardUrl) => Build(
        subject: "Welcome to NeuroPath",
        preheader: "Your e-mail is verified. Here's how to get the most out of NeuroPath.",
        heading: $"You're all set, {firstName}!",
        paragraphs: new[]
        {
            "Your e-mail is verified and your account is active. A few minutes of training a day is all it takes — here's where to start:",
        },
        button: ("Start training", dashboardUrl, Brand),
        note: "Tip: train a little every day to build your streak and climb the weekly leaderboard.",
        features: new[]
        {
            ("01", "Brain games", "Memory, attention, logic and speed games that score you automatically."),
            ("02", "Courses & quizzes", "Short lessons about how your brain works, with quizzes to lock it in."),
            ("03", "Streaks & points", "Earn points, unlock achievements and compete on the leaderboard."),
        });

    private static EmailContent Build(
        string subject,
        string preheader,
        string heading,
        IReadOnlyList<string> paragraphs,
        (string Text, string Url, string Color) button,
        string note,
        IReadOnlyList<(string Icon, string Title, string Body)>? features)
    {
        var html = new StringBuilder();
        html.Append($"""
            <!DOCTYPE html>
            <html lang="en">
            <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <meta name="color-scheme" content="light">
            <title>{E(subject)}</title>
            </head>
            <body style="margin:0;padding:0;background:{Page};-webkit-text-size-adjust:100%;">
            <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">{E(preheader)}</div>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:{Page};">
            <tr><td align="center" style="padding:32px 12px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;">
            <tr><td style="padding:0 4px 16px;font-family:{Font};">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
                <td style="width:36px;height:36px;border-radius:10px;background:{Brand};color:#ffffff;font-weight:800;font-size:18px;text-align:center;line-height:36px;">N</td>
                <td style="padding-left:10px;font-size:20px;font-weight:800;color:{Ink};letter-spacing:-0.3px;">Neuro<span style="color:{Brand};">Path</span></td>
              </tr></table>
            </td></tr>
            <tr><td style="background:#ffffff;border-radius:14px;border:1px solid {Line};overflow:hidden;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
              <tr><td style="height:4px;background:{Brand};font-size:0;line-height:0;">&nbsp;</td></tr>
              <tr><td style="padding:36px 36px 8px;font-family:{Font};">
                
                <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;font-weight:600;color:{Ink};letter-spacing:-0.6px;">{E(heading)}</h1>
            """);

        foreach (var p in paragraphs)
            html.Append($"""<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:{Muted};">{E(p)}</p>""");

        if (features is { Count: > 0 })
        {
            html.Append("""<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 8px;">""");
            foreach (var (icon, title, body) in features)
            {
                html.Append($"""
                    <tr><td style="padding:0 0 12px;">
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:{Page};border-radius:12px;">
                      <tr>
                        <td width="44" valign="top" style="padding:15px 0 14px 16px;font-family:{Mono};font-size:13px;line-height:1.4;font-weight:600;color:{Brand};">{icon}</td>
                        <td style="padding:14px 16px 14px 4px;font-family:{Font};">
                          <div style="font-size:15px;font-weight:700;color:{Ink};">{E(title)}</div>
                          <div style="font-size:14px;line-height:1.5;color:{Muted};">{E(body)}</div>
                        </td>
                      </tr></table>
                    </td></tr>
                    """);
            }
            html.Append("</table>");
        }

        var href = E(button.Url);
        html.Append($"""
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:12px 0 24px;">
                <tr><td align="center" style="border-radius:8px;background:{button.Color};">
                  <a href="{href}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:{Font};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">{E(button.Text)} &rarr;</a>
                </td></tr></table>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:{Muted};">{E(note)}</p>
              </td></tr>
              <tr><td style="padding:20px 36px 28px;border-top:1px solid {Line};font-family:{Font};">
                <p style="margin:0 0 6px;font-size:12px;color:{Muted};">Button not working? Copy this link into your browser:</p>
                <p style="margin:0;font-size:12px;line-height:1.5;word-break:break-all;"><a href="{href}" style="color:{BrandDark};">{href}</a></p>
              </td></tr>
              </table>
            </td></tr>
            <tr><td align="center" style="padding:20px 12px 0;font-family:{Font};font-size:12px;line-height:1.6;color:{Muted};">
              NeuroPath · Train your brain, track every step<br>
              You received this e-mail because of activity on your NeuroPath account.<br>
              &copy; {DateTime.UtcNow.Year} NeuroPath
            </td></tr>
            </table>
            </td></tr>
            </table>
            </body>
            </html>
            """);

        var text = new StringBuilder();
        text.AppendLine(heading).AppendLine();
        foreach (var p in paragraphs) text.AppendLine(p).AppendLine();
        if (features is { Count: > 0 })
        {
            foreach (var (_, title, body) in features) text.AppendLine($"- {title}: {body}");
            text.AppendLine();
        }
        text.AppendLine($"{button.Text}: {button.Url}").AppendLine();
        text.AppendLine(note).AppendLine();
        text.AppendLine("— NeuroPath");

        return new EmailContent(subject, html.ToString(), text.ToString());
    }

    private static string E(string value) => WebUtility.HtmlEncode(value);
}
