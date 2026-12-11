namespace NeuroPath.Core.Interfaces;

public interface IEmailService
{
    Task SendVerificationEmailAsync(string email, string firstName, string token);
    Task SendPasswordResetEmailAsync(string email, string firstName, string token);
    Task SendWelcomeEmailAsync(string email, string firstName);
    /// <summary>Sent when someone asks for a verification link but the account is already verified.</summary>
    Task SendAlreadyVerifiedEmailAsync(string email, string firstName);
}
