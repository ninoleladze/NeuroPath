using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MimeKit;
using NeuroPath.Core.Interfaces;
using NeuroPath.Core.Settings;

namespace NeuroPath.Core.Services;

public class EmailService : IEmailService
{
    private readonly SmtpSettings _smtp;
    private readonly ClientAppSettings _client;
    private readonly ILogger<EmailService> _logger;

    public EmailService(IOptions<SmtpSettings> smtp, IOptions<ClientAppSettings> client, ILogger<EmailService> logger)
    {
        _smtp = smtp.Value;
        _client = client.Value;
        _logger = logger;
    }

    public Task SendVerificationEmailAsync(string email, string firstName, string token)
        => SendAsync(email, EmailTemplates.Verification(firstName, BuildClientUrl("auth/verify-email", token)));

    public Task SendPasswordResetEmailAsync(string email, string firstName, string token)
        => SendAsync(email, EmailTemplates.PasswordReset(firstName, BuildClientUrl("auth/reset-password", token)));

    public Task SendWelcomeEmailAsync(string email, string firstName)
        => SendAsync(email, EmailTemplates.Welcome(firstName, $"{_client.BaseUrl.TrimEnd('/')}/dashboard"));

    public Task SendAlreadyVerifiedEmailAsync(string email, string firstName)
        => SendAsync(email, EmailTemplates.AlreadyVerified(firstName, $"{_client.BaseUrl.TrimEnd('/')}/login", $"{_client.BaseUrl.TrimEnd('/')}/forgot-password"));

    private string BuildClientUrl(string path, string token)
        => $"{_client.BaseUrl.TrimEnd('/')}/{path}?token={Uri.EscapeDataString(token)}";

    private async Task SendAsync(string to, EmailContent content)
    {
        if (_smtp.LogEmailsInsteadOfSending)
        {
            _logger.LogWarning("Email delivery is disabled. To: {To} | Subject: {Subject} | Body: {Body}", to, content.Subject, content.Text);
            return;
        }

        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(_smtp.FromName, _smtp.FromEmail));
        message.To.Add(MailboxAddress.Parse(to));
        message.Subject = content.Subject;
        // HTML plus a plain-text alternative: better rendering everywhere and a lower spam score.
        message.Body = new BodyBuilder { HtmlBody = content.Html, TextBody = content.Text }.ToMessageBody();

        try
        {
            using var client = new SmtpClient();
            var socketOptions = _smtp.EnableSsl ? SecureSocketOptions.StartTls : SecureSocketOptions.None;
            await client.ConnectAsync(_smtp.Host, _smtp.Port, socketOptions);
            if (!string.IsNullOrEmpty(_smtp.Username))
                await client.AuthenticateAsync(_smtp.Username, _smtp.Password);
            await client.SendAsync(message);
            await client.DisconnectAsync(true);
            _logger.LogInformation("Sent email \"{Subject}\"", content.Subject);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to send email \"{Subject}\"", content.Subject);
        }
    }
}
