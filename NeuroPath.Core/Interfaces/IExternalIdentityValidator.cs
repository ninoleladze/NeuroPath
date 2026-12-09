using NeuroPath.Core.Models.DTOs.Auth;

namespace NeuroPath.Core.Interfaces;

public interface IExternalIdentityValidator
{
    /// <summary>Checks the token with the provider. Throws UnauthorizedAccessException when it is not valid.</summary>
    Task<ExternalIdentity> ValidateAsync(string provider, string token, CancellationToken cancellationToken = default);
}
