using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using NeuroPath.Core.Interfaces;
using Microsoft.Extensions.Options;
using NeuroPath.Core.Models.DTOs.Auth;
using NeuroPath.Core.Settings;

namespace NeuroPath.API.Controllers;

[Route("api/auth")]
public class AuthController : ApiControllerBase
{
    private readonly IAuthService _auth;
    private readonly IExternalIdentityValidator _external;
    private readonly ExternalAuthSettings _externalSettings;

    public AuthController(IAuthService auth, IExternalIdentityValidator external, IOptions<ExternalAuthSettings> externalSettings)
    {
        _auth = auth;
        _external = external;
        _externalSettings = externalSettings.Value;
    }

    /// <summary>Public ids for the Google and Facebook buttons; a null id means that provider is off.</summary>
    [HttpGet("external-providers")]
    [AllowAnonymous]
    public ActionResult<ExternalProvidersDto> ExternalProviders() => Ok(new ExternalProvidersDto
    {
        GoogleClientId = _externalSettings.GoogleEnabled ? _externalSettings.GoogleClientId : null,
        FacebookAppId = _externalSettings.FacebookEnabled ? _externalSettings.FacebookAppId : null
    });

    [HttpPost("google")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public Task<ActionResult<AuthResponseDto>> Google(ExternalLoginDto dto, CancellationToken ct)
        => ExternalLoginAsync(Core.Models.DTOs.Auth.ExternalProviders.Google, dto, ct);

    [HttpPost("facebook")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public Task<ActionResult<AuthResponseDto>> Facebook(ExternalLoginDto dto, CancellationToken ct)
        => ExternalLoginAsync(Core.Models.DTOs.Auth.ExternalProviders.Facebook, dto, ct);

    private async Task<ActionResult<AuthResponseDto>> ExternalLoginAsync(string provider, ExternalLoginDto dto, CancellationToken ct)
    {
        var identity = await _external.ValidateAsync(provider, dto.Token, ct);
        return Ok(await _auth.ExternalLoginAsync(identity, ClientIp));
    }

    [HttpPost("register")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponseDto>> Register(RegisterDto dto)
        => Ok(await _auth.RegisterAsync(dto, ClientIp));

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponseDto>> Login(LoginDto dto)
        => Ok(await _auth.LoginAsync(dto, ClientIp));

    [HttpPost("refresh")]
    [AllowAnonymous]
    public async Task<ActionResult<AuthResponseDto>> Refresh(RefreshTokenDto dto)
        => Ok(await _auth.RefreshAsync(dto.RefreshToken, ClientIp));

    [HttpPost("verify-email")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> VerifyEmail(VerifyEmailDto dto)
        => await _auth.VerifyEmailAsync(dto.Token) ? NoContent() : BadRequest(new ProblemDetails { Title = "Invalid or expired token." });

    [HttpPost("resend-verification")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ResendVerification(ResendVerificationDto dto)
    {
        await _auth.ResendVerificationEmailAsync(dto.Email);
        return Accepted();
    }

    [HttpPost("forgot-password")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ForgotPassword(ForgotPasswordDto dto)
    {
        await _auth.ForgotPasswordAsync(dto.Email, ClientIp);
        return Accepted();
    }

    [HttpPost("reset-password")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ResetPassword(ResetPasswordDto dto)
        => await _auth.ResetPasswordAsync(dto) ? NoContent() : BadRequest(new ProblemDetails { Title = "Invalid or expired token." });

    [HttpPost("change-password")]
    [Authorize]
    public async Task<IActionResult> ChangePassword(ChangePasswordDto dto)
        => NoContentOrNotFound(await _auth.ChangePasswordAsync(CurrentUserId, dto));

    [HttpPost("logout")]
    [Authorize]
    public async Task<IActionResult> Logout()
    {
        await _auth.LogoutAsync(CurrentUserId);
        return NoContent();
    }
}
