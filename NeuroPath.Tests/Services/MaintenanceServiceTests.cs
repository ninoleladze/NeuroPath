using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using NeuroPath.Core.Common;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Models.Domain.Challenges;
using NeuroPath.Core.Models.Domain.Identity;
using NeuroPath.Core.Services;
using NeuroPath.Core.Settings;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

public class MaintenanceServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    private MaintenanceService CreateService(int streakResetAfterDays = 3, int revokedRetentionDays = 30)
        => new(_database.Context, null!, null!, Options.Create(new BackgroundJobSettings
        {
            StreakResetAfterDays = streakResetAfterDays,
            RevokedTokenRetentionDays = revokedRetentionDays
        }));

    [Fact]
    public async Task ResetBrokenStreaks_ResetsOnlyStreaksOlderThanTheCutoff()
    {
        await TestData.AddUserAsync(_database.Context, "stale");
        await TestData.AddUserAsync(_database.Context, "recent");
        await TestData.AddStreakAsync(_database.Context, "stale", current: 9, lastActivity: DateTime.UtcNow.AddDays(-5));
        await TestData.AddStreakAsync(_database.Context, "recent", current: 4, lastActivity: DateTime.UtcNow.AddDays(-1));

        var reset = await CreateService().ResetBrokenStreaksAsync();

        await using var check = _database.NewContext();
        Assert.Equal(1, reset);
        var stale = await check.Streaks.SingleAsync(s => s.UserId == "stale");
        Assert.Equal(0, stale.CurrentStreak);
        Assert.Equal(9, stale.LongestStreak);
        Assert.Equal(4, (await check.Streaks.SingleAsync(s => s.UserId == "recent")).CurrentStreak);
    }

    [Fact]
    public async Task ResetBrokenStreaks_NeverUsesACutoffShorterThanThreeDays()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddStreakAsync(_database.Context, "player", current: 3, lastActivity: DateTime.UtcNow.AddDays(-2));

        var reset = await CreateService(streakResetAfterDays: 1).ResetBrokenStreaksAsync();

        Assert.Equal(0, reset);
    }

    [Fact]
    public async Task PurgeExpiredTokens_KeepsActiveAndRecentlyRevokedTokens()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        var now = DateTime.UtcNow;
        _database.Context.RefreshTokens.AddRange(
            new RefreshToken { UserId = "player", TokenHash = "active", ExpiresAt = now.AddDays(5) },
            new RefreshToken { UserId = "player", TokenHash = "expired", ExpiresAt = now.AddMinutes(-1) },
            new RefreshToken { UserId = "player", TokenHash = "old-revoked", ExpiresAt = now.AddDays(5), RevokedAt = now.AddDays(-40) },
            new RefreshToken { UserId = "player", TokenHash = "new-revoked", ExpiresAt = now.AddDays(5), RevokedAt = now.AddDays(-1) });
        await _database.Context.SaveChangesAsync();

        var purged = await CreateService().PurgeExpiredTokensAsync();

        await using var check = _database.NewContext();
        Assert.Equal(2, purged);
        var remaining = await check.RefreshTokens.Select(t => t.TokenHash).OrderBy(h => h).ToListAsync();
        Assert.Equal(new[] { "active", "new-revoked" }, remaining);
    }

    [Fact]
    public async Task CloseFinishedChallenges_FailsUnfinishedParticipantsAndDeactivatesTheChallenge()
    {
        await TestData.AddUserAsync(_database.Context, "joined");
        await TestData.AddUserAsync(_database.Context, "winner");
        var now = DateTime.UtcNow;
        var finished = new WeeklyChallenge { Title = "Past", Description = "Past", StartDate = now.AddDays(-14), EndDate = now.AddDays(-7), TargetExerciseCount = 5, TargetPoints = 100 };
        var running = new WeeklyChallenge { Title = "Now", Description = "Now", StartDate = now.AddDays(-1), EndDate = now.AddDays(6), TargetExerciseCount = 5, TargetPoints = 100 };
        _database.Context.WeeklyChallenges.AddRange(finished, running);
        await _database.Context.SaveChangesAsync();
        _database.Context.UserChallenges.AddRange(
            new UserChallenge { UserId = "joined", WeeklyChallengeId = finished.Id, Status = ChallengeStatus.Joined },
            new UserChallenge { UserId = "winner", WeeklyChallengeId = finished.Id, Status = ChallengeStatus.Completed },
            new UserChallenge { UserId = "joined", WeeklyChallengeId = running.Id, Status = ChallengeStatus.Joined });
        await _database.Context.SaveChangesAsync();

        await CreateService().CloseFinishedChallengesAsync();

        await using var check = _database.NewContext();
        Assert.False((await check.WeeklyChallenges.SingleAsync(c => c.Id == finished.Id)).IsActive);
        Assert.True((await check.WeeklyChallenges.SingleAsync(c => c.Id == running.Id)).IsActive);
        Assert.Equal(ChallengeStatus.Failed, (await check.UserChallenges.SingleAsync(c => c.UserId == "joined" && c.WeeklyChallengeId == finished.Id)).Status);
        Assert.Equal(ChallengeStatus.Completed, (await check.UserChallenges.SingleAsync(c => c.UserId == "winner")).Status);
        Assert.Equal(ChallengeStatus.Joined, (await check.UserChallenges.SingleAsync(c => c.WeeklyChallengeId == running.Id)).Status);
    }

    [Fact]
    public async Task EnsureWeeklyChallenge_CreatesOneMondayToSundayChallenge_OnlyOnce()
    {
        var wednesday = new DateTime(2026, 12, 23, 15, 30, 0, DateTimeKind.Utc);

        var created = await CreateService().EnsureWeeklyChallengeAsync(wednesday);
        var again = await CreateService().EnsureWeeklyChallengeAsync(wednesday.AddDays(2));

        await using var check = _database.NewContext();
        var challenge = await check.WeeklyChallenges.SingleAsync();
        Assert.Equal(1, created);
        Assert.Equal(0, again);
        Assert.Equal(new DateTime(2026, 12, 21, 0, 0, 0, DateTimeKind.Utc), challenge.StartDate);
        Assert.Equal(new DateTime(2026, 12, 27, 23, 59, 59, DateTimeKind.Utc), challenge.EndDate);
        Assert.True(challenge.IsActive);
        Assert.False(challenge.IsTeamChallenge);
        Assert.True(challenge.TargetExerciseCount > 0 && challenge.TargetPoints > 0 && challenge.BonusPoints > 0);
        Assert.Contains(WeeklyChallengeTemplates.All, t => t.Title == challenge.Title);
    }

    [Fact]
    public async Task EnsureWeeklyChallenge_NextWeek_GetsItsOwnChallengeWithADifferentTemplate()
    {
        var monday = new DateTime(2026, 12, 21, 0, 0, 0, DateTimeKind.Utc);

        await CreateService().EnsureWeeklyChallengeAsync(monday);
        var created = await CreateService().EnsureWeeklyChallengeAsync(monday.AddDays(7));

        await using var check = _database.NewContext();
        var titles = await check.WeeklyChallenges.OrderBy(c => c.StartDate).Select(c => c.Title).ToListAsync();
        Assert.Equal(1, created);
        Assert.Equal(2, titles.Count);
        Assert.NotEqual(titles[0], titles[1]);
    }

    [Fact]
    public async Task EnsureWeeklyChallenge_KeepsAdminChallenge_ButIgnoresTeamChallenges()
    {
        var now = new DateTime(2026, 12, 23, 9, 0, 0, DateTimeKind.Utc);
        _database.Context.WeeklyChallenges.Add(new WeeklyChallenge
        {
            Title = "Team sprint", Description = "Teams", StartDate = now.AddDays(-1), EndDate = now.AddDays(3),
            TargetExerciseCount = 0, TargetPoints = 1000, IsTeamChallenge = true
        });
        await _database.Context.SaveChangesAsync();

        Assert.Equal(1, await CreateService().EnsureWeeklyChallengeAsync(now));

        var nextWeek = now.AddDays(7);
        _database.Context.WeeklyChallenges.Add(new WeeklyChallenge
        {
            Title = "Admin special", Description = "Made by hand", StartDate = nextWeek.AddDays(-1), EndDate = nextWeek.AddDays(1),
            TargetExerciseCount = 3, TargetPoints = 100, IsActive = false
        });
        await _database.Context.SaveChangesAsync();

        Assert.Equal(0, await CreateService().EnsureWeeklyChallengeAsync(nextWeek));
        await using var check = _database.NewContext();
        Assert.Equal(3, await check.WeeklyChallenges.CountAsync());
    }

    [Fact]
    public async Task EnsureWeeklyTeamChallenge_CreatesOnePointsOnlyTeamChallengePerWeek()
    {
        var wednesday = new DateTime(2026, 12, 23, 15, 30, 0, DateTimeKind.Utc);

        var individual = await CreateService().EnsureWeeklyChallengeAsync(wednesday);
        var created = await CreateService().EnsureWeeklyTeamChallengeAsync(wednesday);
        var again = await CreateService().EnsureWeeklyTeamChallengeAsync(wednesday.AddDays(3));
        var nextWeek = await CreateService().EnsureWeeklyTeamChallengeAsync(wednesday.AddDays(7));

        await using var check = _database.NewContext();
        var teams = await check.WeeklyChallenges.Where(c => c.IsTeamChallenge).OrderBy(c => c.StartDate).ToListAsync();
        Assert.Equal((1, 1, 0, 1), (individual, created, again, nextWeek));
        Assert.Equal(2, teams.Count);
        Assert.Equal(new DateTime(2026, 12, 21, 0, 0, 0, DateTimeKind.Utc), teams[0].StartDate);
        Assert.Equal(new DateTime(2026, 12, 27, 23, 59, 59, DateTimeKind.Utc), teams[0].EndDate);
        Assert.All(teams, c =>
        {
            Assert.True(c.IsActive);
            Assert.Equal(0, c.TargetExerciseCount);
            Assert.Null(c.TargetAccuracy);
            Assert.True(c.TargetPoints > 0 && c.BonusPoints > 0);
            Assert.Contains(WeeklyChallengeTemplates.Teams, t => t.Title == c.Title);
        });
        Assert.NotEqual(teams[0].Title, teams[1].Title);
        Assert.Equal(1, await check.WeeklyChallenges.CountAsync(c => !c.IsTeamChallenge));
    }

    [Fact]
    public async Task EnsureWeeklyTeamChallenge_KeepsAnAdminTeamChallenge_EvenWhenSwitchedOff()
    {
        var now = new DateTime(2026, 12, 23, 9, 0, 0, DateTimeKind.Utc);
        _database.Context.WeeklyChallenges.Add(new WeeklyChallenge
        {
            Title = "Admin team special", Description = "Made by hand", StartDate = now.AddDays(-1), EndDate = now.AddDays(1),
            TargetExerciseCount = 0, TargetPoints = 5000, IsTeamChallenge = true, IsActive = false
        });
        await _database.Context.SaveChangesAsync();

        Assert.Equal(0, await CreateService().EnsureWeeklyTeamChallengeAsync(now));
        await using var check = _database.NewContext();
        Assert.Equal(1, await check.WeeklyChallenges.CountAsync());
    }
}
