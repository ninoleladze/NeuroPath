using System.Net;
using System.Net.Http.Json;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Models.DTOs.Auth;
using NeuroPath.Core.Services;
using NeuroPath.Core.Settings;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Auth;

public class ExternalLoginTests
{
    private const string Email = "maria.k@gmail.test";

    private static ExternalIdentity Google(string email = Email, bool verified = true, string key = "google-sub-1")
        => new(ExternalProviders.Google, key, email, verified, "Maria", "K", "https://example.test/m.png");

    [Fact]
    public async Task NewPerson_GetsVerifiedAccountProfileAndTokens()
    {
        using var host = await IdentityTestHost.CreateAsync();

        var response = await host.RunAsync(auth => auth.ExternalLoginAsync(Google(), null));

        Assert.False(string.IsNullOrEmpty(response.AccessToken));
        Assert.False(string.IsNullOrEmpty(response.RefreshToken));
        Assert.Equal("maria.k", response.UserName);
        Assert.Contains("User", response.Roles);

        await using var db = host.NewContext();
        var user = await db.Users.SingleAsync(u => u.Email == Email);
        Assert.True(user.IsEmailVerified);
        Assert.Null(user.PasswordHash);
        Assert.Equal("https://example.test/m.png", user.AvatarUrl);
        Assert.True(await db.UserLogins.AnyAsync(l => l.UserId == user.Id && l.LoginProvider == "Google"));
        Assert.Equal("Maria", (await db.UserProfiles.SingleAsync(p => p.UserId == user.Id)).FirstName);
        Assert.True(await db.Streaks.AnyAsync(s => s.UserId == user.Id));
    }

    [Fact]
    public async Task SecondSignIn_ReusesTheSameAccount()
    {
        using var host = await IdentityTestHost.CreateAsync();

        var first = await host.RunAsync(auth => auth.ExternalLoginAsync(Google(), null));
        var second = await host.RunAsync(auth => auth.ExternalLoginAsync(Google(), null));

        Assert.Equal(first.UserId, second.UserId);
        await using var db = host.NewContext();
        Assert.Equal(1, await db.Users.CountAsync());
    }

    [Fact]
    public async Task VerifiedEmailAccount_IsLinked_AndPasswordStillWorks()
    {
        using var host = await IdentityTestHost.CreateAsync();
        await host.RegisterVerifiedUserAsync(Email);

        var response = await host.RunAsync(auth => auth.ExternalLoginAsync(Google(), null));

        var login = await host.LoginAsync(Email);
        Assert.Equal(login.UserId, response.UserId);
    }

    [Fact]
    public async Task UnverifiedSignUp_LosesItsPassword_WhenTheRealOwnerSignsIn()
    {
        using var host = await IdentityTestHost.CreateAsync();
        await host.RegisterAsync(Email); // someone registered the address but never confirmed it

        await host.RunAsync(auth => auth.ExternalLoginAsync(Google(), null));

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => host.LoginAsync(Email));
        await using var db = host.NewContext();
        var user = await db.Users.SingleAsync(u => u.Email == Email);
        Assert.True(user.IsEmailVerified);
        Assert.Null(user.PasswordHash);
    }

    [Fact]
    public async Task ProviderWithoutConfirmedEmail_IsRejected()
    {
        using var host = await IdentityTestHost.CreateAsync();

        await Assert.ThrowsAsync<BusinessRuleException>(() => host.RunAsync(auth => auth.ExternalLoginAsync(Google(verified: false), null)));
        await Assert.ThrowsAsync<BusinessRuleException>(() => host.RunAsync(auth =>
            auth.ExternalLoginAsync(new ExternalIdentity(ExternalProviders.Facebook, "fb-1", null, false, "A", "B", null), null)));
    }

    [Fact]
    public async Task TakenUserName_GetsDigitsAdded()
    {
        using var host = await IdentityTestHost.CreateAsync();
        await host.RegisterVerifiedUserAsync("maria.k@other.test");

        var response = await host.RunAsync(auth => auth.ExternalLoginAsync(Google(), null));

        Assert.StartsWith("maria.k", response.UserName);
        Assert.NotEqual("maria.k", response.UserName);
    }

    [Fact]
    public async Task BlockedAccount_CannotSignInWithProvider()
    {
        using var host = await IdentityTestHost.CreateAsync();
        await host.RunAsync(auth => auth.ExternalLoginAsync(Google(), null));
        await using (var db = host.NewContext())
        {
            var user = await db.Users.SingleAsync();
            user.IsBlocked = true;
            await db.SaveChangesAsync();
        }

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => host.RunAsync(auth => auth.ExternalLoginAsync(Google(), null)));
    }
}

public class ExternalIdentityValidatorTests
{
    private static readonly ExternalAuthSettings Settings = new()
    {
        GoogleClientId = "client-id.apps.googleusercontent.com",
        FacebookAppId = "111",
        FacebookAppSecret = "test-secret"
    };

    private static ExternalIdentityValidator Create(Func<HttpRequestMessage, HttpResponseMessage> graph, ExternalAuthSettings? settings = null)
        => new(new HttpClient(new StubHandler(graph)), Options.Create(settings ?? Settings), NullLogger<ExternalIdentityValidator>.Instance);

    private static HttpResponseMessage Json(string json)
        => new(HttpStatusCode.OK) { Content = new StringContent(json, Encoding.UTF8, "application/json") };

    private static HttpResponseMessage FacebookGraph(HttpRequestMessage request, string appId = "111")
        => request.RequestUri!.AbsolutePath.EndsWith("/debug_token")
            ? Json("{\"data\":{\"is_valid\":true,\"app_id\":\"" + appId + "\",\"user_id\":\"42\"}}")
            : Json("""{"id":"42","email":"fb@example.test","first_name":"Lia","last_name":"G","picture":{"data":{"url":"https://p.test/a.jpg","is_silhouette":false}}}""");

    [Fact]
    public async Task Facebook_ValidToken_ReturnsConfirmedIdentity_AndSendsAppSecretProof()
    {
        string? profileQuery = null;
        var validator = Create(request =>
        {
            if (request.RequestUri!.AbsolutePath.EndsWith("/me")) profileQuery = request.RequestUri.Query;
            return FacebookGraph(request);
        });

        var identity = await validator.ValidateAsync(ExternalProviders.Facebook, "user-token");

        Assert.Equal("42", identity.ProviderKey);
        Assert.Equal("fb@example.test", identity.Email);
        Assert.True(identity.EmailVerified);
        Assert.Equal("https://p.test/a.jpg", identity.PictureUrl);
        Assert.Contains("appsecret_proof=", profileQuery);
    }

    [Fact]
    public async Task Facebook_TokenForAnotherApp_IsRejected()
    {
        var validator = Create(request => FacebookGraph(request, appId: "999"));

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => validator.ValidateAsync(ExternalProviders.Facebook, "user-token"));
    }

    [Fact]
    public async Task Facebook_InvalidToken_IsRejected()
    {
        var validator = Create(_ => Json("""{"data":{"is_valid":false}}"""));

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => validator.ValidateAsync(ExternalProviders.Facebook, "user-token"));
    }

    [Fact]
    public async Task Google_ForgedToken_IsRejected()
    {
        var validator = Create(_ => throw new InvalidOperationException("Google tokens are checked offline."));

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => validator.ValidateAsync(ExternalProviders.Google, "not.a.jwt"));
    }

    [Fact]
    public async Task ProviderWithoutSettings_IsReportedAsNotConfigured()
    {
        var validator = Create(_ => throw new InvalidOperationException(), new ExternalAuthSettings());

        await Assert.ThrowsAsync<BusinessRuleException>(() => validator.ValidateAsync(ExternalProviders.Google, "token"));
        await Assert.ThrowsAsync<BusinessRuleException>(() => validator.ValidateAsync(ExternalProviders.Facebook, "token"));
    }

    private sealed class StubHandler(Func<HttpRequestMessage, HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            => Task.FromResult(respond(request));
    }
}

public class ExternalLoginEndpointTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task ProvidersEndpoint_HidesProvidersThatAreNotConfigured()
    {
        var providers = await factory.CreateClient().GetFromJsonAsync<ExternalProvidersDto>("/api/auth/external-providers");

        Assert.NotNull(providers);
        Assert.Null(providers.GoogleClientId);
        Assert.Null(providers.FacebookAppId);
    }

    [Fact]
    public async Task SignInWithUnconfiguredProvider_IsBadRequest_NotServerError()
    {
        var response = await factory.CreateClient().PostAsJsonAsync("/api/auth/google", new ExternalLoginDto { Token = "x" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
