using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Models.Domain.Challenges;
using NeuroPath.Core.Models.Domain.Social;
using NeuroPath.Core.Services;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

public class ProgressionServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    [Fact]
    public async Task AwardPoints_UpdatesTotalAndBalanceAndWritesLedger()
    {
        await TestData.AddUserAsync(_database.Context, "player", balance: 5, totalPoints: 5);
        var service = new ProgressionService(_database.Context);

        await service.AwardPointsAsync("player", 20, PointSource.Exercise, 7);
        await _database.Context.SaveChangesAsync();

        await using var check = _database.NewContext();
        var user = await check.Users.SingleAsync(u => u.Id == "player");
        var ledger = await check.PointTransactions.SingleAsync();
        Assert.Equal(25, user.TotalPoints);
        Assert.Equal(25, user.CurrentBalance);
        Assert.Equal(20, ledger.Amount);
        Assert.Equal(PointSource.Exercise, ledger.Source);
        Assert.Equal(7, ledger.ReferenceId);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-10)]
    public async Task AwardPoints_NonPositiveAmount_DoesNothing(int amount)
    {
        await TestData.AddUserAsync(_database.Context, "player", balance: 5, totalPoints: 5);

        await new ProgressionService(_database.Context).AwardPointsAsync("player", amount, PointSource.Quiz);
        await _database.Context.SaveChangesAsync();

        await using var check = _database.NewContext();
        Assert.Equal(5, (await check.Users.SingleAsync()).TotalPoints);
        Assert.Equal(0, await check.PointTransactions.CountAsync());
    }

    [Fact]
    public async Task RegisterActivity_ConsecutiveDay_IncrementsStreak()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddStreakAsync(_database.Context, "player", current: 3, lastActivity: DateTime.UtcNow.AddDays(-1));

        await new ProgressionService(_database.Context).RegisterActivityAsync("player");
        await _database.Context.SaveChangesAsync();

        await using var check = _database.NewContext();
        var streak = await check.Streaks.SingleAsync();
        Assert.Equal(4, streak.CurrentStreak);
        Assert.Equal(4, streak.LongestStreak);
    }

    [Fact]
    public async Task RegisterActivity_SameDay_DoesNotChangeStreak()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddStreakAsync(_database.Context, "player", current: 3, lastActivity: DateTime.UtcNow);

        await new ProgressionService(_database.Context).RegisterActivityAsync("player");
        await _database.Context.SaveChangesAsync();

        await using var check = _database.NewContext();
        Assert.Equal(3, (await check.Streaks.SingleAsync()).CurrentStreak);
    }

    [Fact]
    public async Task RegisterActivity_MissedDayWithoutFreeze_ResetsStreak()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddStreakAsync(_database.Context, "player", current: 5, lastActivity: DateTime.UtcNow.AddDays(-2));

        await new ProgressionService(_database.Context).RegisterActivityAsync("player");
        await _database.Context.SaveChangesAsync();

        await using var check = _database.NewContext();
        var streak = await check.Streaks.SingleAsync();
        Assert.Equal(1, streak.CurrentStreak);
        Assert.Equal(5, streak.LongestStreak);
    }

    [Fact]
    public async Task RegisterActivity_MissedDayWithFreeze_KeepsStreakAndUsesFreeze()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddStreakAsync(_database.Context, "player", current: 5, lastActivity: DateTime.UtcNow.AddDays(-2), freezes: 1);

        await new ProgressionService(_database.Context).RegisterActivityAsync("player");
        await _database.Context.SaveChangesAsync();

        await using var check = _database.NewContext();
        var streak = await check.Streaks.SingleAsync();
        Assert.Equal(6, streak.CurrentStreak);
        Assert.Equal(0, streak.StreakFreezeCount);
    }

    [Fact]
    public async Task RegisterActivity_FirstActivityAfterRegistration_StartsStreakAtOne()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddStreakAsync(_database.Context, "player", current: 0, lastActivity: DateTime.UtcNow);

        await new ProgressionService(_database.Context).RegisterActivityAsync("player");
        await _database.Context.SaveChangesAsync();

        await using var check = _database.NewContext();
        Assert.Equal(1, (await check.Streaks.SingleAsync()).CurrentStreak);
    }

    private async Task<WeeklyChallenge> AddRunningChallengeAsync(string userId)
    {
        var challenge = new WeeklyChallenge
        {
            Title = "Ten-Game Week", Description = "Play ten games", StartDate = DateTime.UtcNow.AddDays(-1), EndDate = DateTime.UtcNow.AddDays(5),
            TargetExerciseCount = 2, TargetPoints = 0, BonusPoints = 150
        };
        _database.Context.WeeklyChallenges.Add(challenge);
        await _database.Context.SaveChangesAsync();
        _database.Context.UserChallenges.Add(new UserChallenge { UserId = userId, WeeklyChallengeId = challenge.Id });
        await _database.Context.SaveChangesAsync();
        return challenge;
    }

    [Fact]
    public async Task ChallengeProgress_ReachingTheTargets_AwardsBonusAndNotifiesOnce()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        var challenge = await AddRunningChallengeAsync("player");
        var service = new ProgressionService(_database.Context);

        await service.ApplyChallengeProgressAsync("player", 10, countsAsExercise: true, accuracy: 90m);
        await _database.Context.SaveChangesAsync();
        Assert.Equal(0, await _database.Context.Notifications.CountAsync());

        await service.ApplyChallengeProgressAsync("player", 10, countsAsExercise: true, accuracy: 90m);
        await _database.Context.SaveChangesAsync();
        await service.ApplyChallengeProgressAsync("player", 10, countsAsExercise: true, accuracy: 90m);
        await _database.Context.SaveChangesAsync();

        await using var check = _database.NewContext();
        var notification = await check.Notifications.SingleAsync();
        Assert.Equal("player", notification.UserId);
        Assert.Equal(NotificationType.ChallengeCompleted, notification.Type);
        Assert.Equal(challenge.Id, notification.ReferenceId);
        Assert.Contains("150 bonus points", notification.Message);
        Assert.Equal(ChallengeStatus.Completed, (await check.UserChallenges.SingleAsync()).Status);
        Assert.Equal(150, (await check.Users.SingleAsync()).TotalPoints);
    }

    [Fact]
    public async Task TeamChallengeProgress_ReachingTheTarget_AddsBonusToTeamAndNotifiesEveryMemberOnce()
    {
        await TestData.AddUserAsync(_database.Context, "leader");
        await TestData.AddUserAsync(_database.Context, "mate");
        await TestData.AddUserAsync(_database.Context, "outsider");
        var team = new Team { Name = "Night Owls", CreatedByUserId = "leader" };
        team.TeamMembers.Add(new TeamMember { UserId = "leader", Role = TeamRole.Leader });
        team.TeamMembers.Add(new TeamMember { UserId = "mate", Role = TeamRole.Member });
        var challenge = new WeeklyChallenge
        {
            Title = "Team Sprint", Description = "Earn 100 points together", StartDate = DateTime.UtcNow.AddDays(-1), EndDate = DateTime.UtcNow.AddDays(5),
            TargetPoints = 100, BonusPoints = 80, IsTeamChallenge = true
        };
        _database.Context.AddRange(team, challenge);
        await _database.Context.SaveChangesAsync();
        _database.Context.TeamChallengeEntries.Add(new TeamChallengeEntry { TeamId = team.Id, WeeklyChallengeId = challenge.Id });
        await _database.Context.SaveChangesAsync();
        var service = new ProgressionService(_database.Context);

        await service.ApplyChallengeProgressAsync("leader", 60, countsAsExercise: true, accuracy: 90m);
        await _database.Context.SaveChangesAsync();
        Assert.Equal(0, await _database.Context.Notifications.CountAsync());

        await service.ApplyChallengeProgressAsync("mate", 50, countsAsExercise: true, accuracy: 90m);
        await _database.Context.SaveChangesAsync();
        await service.ApplyChallengeProgressAsync("leader", 10, countsAsExercise: true, accuracy: 90m);
        await _database.Context.SaveChangesAsync();

        await using var check = _database.NewContext();
        var notifications = await check.Notifications.OrderBy(n => n.UserId).ToListAsync();
        Assert.Equal(new[] { "leader", "mate" }, notifications.Select(n => n.UserId));
        Assert.All(notifications, n =>
        {
            Assert.Equal(NotificationType.ChallengeCompleted, n.Type);
            Assert.Equal(challenge.Id, n.ReferenceId);
            Assert.Contains("80 bonus team points", n.Message);
        });
        var entry = await check.TeamChallengeEntries.SingleAsync();
        Assert.Equal(ChallengeStatus.Completed, entry.Status);
        Assert.Equal(110, entry.TotalPoints);
        Assert.NotNull(entry.CompletedAt);
        // 60 + 50 + 10 earned by members, plus the 80-point bonus once.
        Assert.Equal(200, (await check.Teams.SingleAsync()).TotalPoints);
    }
}
