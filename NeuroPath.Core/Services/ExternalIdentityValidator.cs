using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Serialization;
using Google.Apis.Auth;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Interfaces;
using NeuroPath.Core.Models.DTOs.Auth;
using NeuroPath.Core.Settings;

namespace NeuroPath.Core.Services;

/// <summary>
/// Confirms a Google ID token or a Facebook access token with the provider itself,
/// so the API never trusts identity data sent by the browser.
/// </summary>
public class ExternalIdentityValidator : IExternalIdentityValidator
{
    private const string GraphBase = "https://graph.facebook.com/v19.0";

    private readonly HttpClient _http;
    private readonly ExternalAuthSettings _settings;
    private readonly ILogger<ExternalIdentityValidator> _logger;

    public ExternalIdentityValidator(HttpClient http, IOptions<ExternalAuthSettings> settings, ILogger<ExternalIdentityValidator> logger)
    {
        _http = http;
        _settings = settings.Value;
        _logger = logger;
    }

    public Task<ExternalIdentity> ValidateAsync(string provider, string token, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(token))
            throw new UnauthorizedAccessException("Missing sign-in token.");

        return provider switch
        {
            ExternalProviders.Google => ValidateGoogleAsync(token),
            ExternalProviders.Facebook => ValidateFacebookAsync(token, cancellationToken),
            _ => throw new BusinessRuleException($"Unknown sign-in provider '{provider}'.")
        };
    }

    private async Task<ExternalIdentity> ValidateGoogleAsync(string idToken)
    {
        if (!_settings.GoogleEnabled)
            throw new BusinessRuleException("Google sign-in is not configured.");

        GoogleJsonWebSignature.Payload payload;
        try
        {
            payload = await GoogleJsonWebSignature.ValidateAsync(idToken, new GoogleJsonWebSignature.ValidationSettings
            {
                Audience = new[] { _settings.GoogleClientId }
            });
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // Covers bad signatures, wrong audience, expiry and plain garbage that is not a JWT at all.
            _logger.LogInformation("Rejected Google ID token: {Reason}", ex.Message);
            throw new UnauthorizedAccessException("Google sign-in failed. Please try again.");
        }

        return new ExternalIdentity(
            ExternalProviders.Google,
            payload.Subject,
            payload.Email,
            payload.EmailVerified,
            payload.GivenName,
            payload.FamilyName,
            payload.Picture);
    }

    private async Task<ExternalIdentity> ValidateFacebookAsync(string accessToken, CancellationToken ct)
    {
        if (!_settings.FacebookEnabled)
            throw new BusinessRuleException("Facebook sign-in is not configured.");

        // 1. The token must be valid and issued to this app, not to some other Facebook app.
        var appToken = Uri.EscapeDataString($"{_settings.FacebookAppId}|{_settings.FacebookAppSecret}");
        var debug = await GetAsync<FacebookDebugResponse>(
            $"{GraphBase}/debug_token?input_token={Uri.EscapeDataString(accessToken)}&access_token={appToken}", ct);
        if (debug?.Data is not { IsValid: true } data || data.AppId != _settings.FacebookAppId || string.IsNullOrEmpty(data.UserId))
            throw new UnauthorizedAccessException("Facebook sign-in failed. Please try again.");

        // 2. Read the profile. appsecret_proof stops a stolen token being replayed from elsewhere.
        var proof = Convert.ToHexStringLower(HMACSHA256.HashData(
            Encoding.UTF8.GetBytes(_settings.FacebookAppSecret), Encoding.UTF8.GetBytes(accessToken)));
        var me = await GetAsync<FacebookProfile>(
            $"{GraphBase}/me?fields=id,email,first_name,last_name,picture.type(large)" +
            $"&access_token={Uri.EscapeDataString(accessToken)}&appsecret_proof={proof}", ct);
        if (me == null || me.Id != data.UserId)
            throw new UnauthorizedAccessException("Facebook sign-in failed. Please try again.");

        // Facebook only returns addresses the person has confirmed with Facebook.
        return new ExternalIdentity(
            ExternalProviders.Facebook,
            me.Id,
            me.Email,
            !string.IsNullOrEmpty(me.Email),
            me.FirstName,
            me.LastName,
            me.Picture?.Data?.IsSilhouette == false ? me.Picture.Data.Url : null);
    }

    private async Task<T?> GetAsync<T>(string url, CancellationToken ct) where T : class
    {
        try
        {
            using var response = await _http.GetAsync(url, ct);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogInformation("Facebook Graph returned {Status}", (int)response.StatusCode);
                return null;
            }
            return await response.Content.ReadFromJsonAsync<T>(ct);
        }
        catch (HttpRequestException ex)
        {
            _logger.LogWarning(ex, "Could not reach Facebook Graph API");
            throw new BusinessRuleException("Facebook is not reachable right now. Please try again.");
        }
    }

    private sealed class FacebookDebugResponse
    {
        [JsonPropertyName("data")] public FacebookDebugData? Data { get; set; }
    }

    private sealed class FacebookDebugData
    {
        [JsonPropertyName("is_valid")] public bool IsValid { get; set; }
        [JsonPropertyName("app_id")] public string? AppId { get; set; }
        [JsonPropertyName("user_id")] public string? UserId { get; set; }
    }

    private sealed class FacebookProfile
    {
        [JsonPropertyName("id")] public string Id { get; set; } = string.Empty;
        [JsonPropertyName("email")] public string? Email { get; set; }
        [JsonPropertyName("first_name")] public string? FirstName { get; set; }
        [JsonPropertyName("last_name")] public string? LastName { get; set; }
        [JsonPropertyName("picture")] public FacebookPicture? Picture { get; set; }
    }

    private sealed class FacebookPicture
    {
        [JsonPropertyName("data")] public FacebookPictureData? Data { get; set; }
    }

    private sealed class FacebookPictureData
    {
        [JsonPropertyName("url")] public string? Url { get; set; }
        [JsonPropertyName("is_silhouette")] public bool IsSilhouette { get; set; }
    }
}
