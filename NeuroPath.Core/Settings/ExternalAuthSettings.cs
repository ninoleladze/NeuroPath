namespace NeuroPath.Core.Settings;

/// <summary>
/// Google and Facebook sign-in. The client and app ids are public; the Facebook app secret is not
/// and must only come from User Secrets or the host's environment (ExternalAuth__FacebookAppSecret).
/// A provider is switched off while its values are empty.
/// </summary>
public class ExternalAuthSettings
{
    public string GoogleClientId { get; set; } = string.Empty;
    public string FacebookAppId { get; set; } = string.Empty;
    public string FacebookAppSecret { get; set; } = string.Empty;

    public bool GoogleEnabled => !string.IsNullOrWhiteSpace(GoogleClientId);
    public bool FacebookEnabled => !string.IsNullOrWhiteSpace(FacebookAppId) && !string.IsNullOrWhiteSpace(FacebookAppSecret);
}
