namespace NeuroPath.Core.Models.DTOs.Auth;

public static class ExternalProviders
{
    public const string Google = "Google";
    public const string Facebook = "Facebook";
}

/// <summary>A person whose identity a provider has already confirmed.</summary>
public sealed record ExternalIdentity(
    string Provider,
    string ProviderKey,
    string? Email,
    bool EmailVerified,
    string? FirstName,
    string? LastName,
    string? PictureUrl);

public class ExternalLoginDto
{
    /// <summary>Google: the ID token (credential). Facebook: the user access token.</summary>
    public string Token { get; set; } = string.Empty;
}

/// <summary>Public ids the client needs to show the sign-in buttons; null when a provider is off.</summary>
public class ExternalProvidersDto
{
    public string? GoogleClientId { get; set; }
    public string? FacebookAppId { get; set; }
}
