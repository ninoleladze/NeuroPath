namespace NeuroPath.Core.Interfaces;

public interface IMaintenanceService
{
    Task<int> CloseFinishedChallengesAsync(CancellationToken cancellationToken = default);
    /// <summary>Creates this week's individual challenge when no individual challenge overlaps the current week. Returns 1 when one was created.</summary>
    Task<int> EnsureWeeklyChallengeAsync(DateTime? utcNow = null, CancellationToken cancellationToken = default);
    /// <summary>Creates this week's team challenge when no team challenge overlaps the current week. Returns 1 when one was created.</summary>
    Task<int> EnsureWeeklyTeamChallengeAsync(DateTime? utcNow = null, CancellationToken cancellationToken = default);
    Task RefreshLeaderboardsAsync(CancellationToken cancellationToken = default);
    Task<int> TakeDueSnapshotsAsync(CancellationToken cancellationToken = default);
    Task<int> PurgeExpiredTokensAsync(CancellationToken cancellationToken = default);
    Task<int> ResetBrokenStreaksAsync(CancellationToken cancellationToken = default);
}
