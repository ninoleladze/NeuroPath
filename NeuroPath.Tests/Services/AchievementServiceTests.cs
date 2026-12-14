using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Models.Domain.Gamification;
using NeuroPath.Core.Models.DTOs.Gamification;
using NeuroPath.Core.Services;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

public class AchievementServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    private AchievementService CreateService() => new(_database.Context, _database.Cache, new ProgressionService(_database.Context));

    private async Task<Achievement> AddAchievementAsync(int? pointsRequired, int bonus = 25, int? streakRequired = null)
    {
        var achievement = new Achievement { Name = $"A{Guid.NewGuid():N}"[..12], Description = "Test", PointsRequired = pointsRequired, StreakDaysRequired = streakRequired, BonusPoints = bonus };
        _database.Context.Achievements.Add(achievement);
        await _database.Context.SaveChangesAsync();
        return achievement;
    }

    [Fact]
    public async Task CheckAndAward_GrantsQualifiedAchievementsOnceWithBonusAndNotification()
    {
        await TestData.AddUserAsync(_database.Context, "player", balance: 500, totalPoints: 500);
        var reachable = await AddAchievementAsync(pointsRequired: 100, bonus: 25);
        await AddAchievementAsync(pointsRequired: 10_000);

        var first = await CreateService().CheckAndAwardAsync("player");
        var second = await CreateService().CheckAndAwardAsync("player");

        Assert.Equal(reachable.Id, Assert.Single(first).AchievementId);
        Assert.Empty(second);

        await using var check = _database.NewContext();
        var user = await check.Users.SingleAsync(u => u.Id == "player");
        Assert.Equal(525, user.TotalPoints);
        Assert.Equal(525, user.CurrentBalance);
        Assert.Equal(1, await check.UserAchievements.CountAsync(a => a.UserId == "player"));
        Assert.Equal(1, await check.Notifications.CountAsync(n => n.UserId == "player" && n.Type == NotificationType.AchievementUnlocked));
        Assert.Equal(1, await check.PointTransactions.CountAsync(t => t.UserId == "player" && t.Source == PointSource.Achievement));
    }

    [Fact]
    public async Task CheckAndAward_RequiresEveryConditionToBeMet()
    {
        await TestData.AddUserAsync(_database.Context, "player", totalPoints: 500);
        await TestData.AddStreakAsync(_database.Context, "player", current: 2, lastActivity: DateTime.UtcNow);
        await AddAchievementAsync(pointsRequired: 100, streakRequired: 7);

        var awarded = await CreateService().CheckAndAwardAsync("player");

        Assert.Empty(awarded);
    }

    [Fact]
    public async Task Delete_IsBlockedOnceSomeoneEarnedTheAchievement()
    {
        await TestData.AddUserAsync(_database.Context, "player", totalPoints: 500);
        var achievement = await AddAchievementAsync(pointsRequired: 1);
        await CreateService().CheckAndAwardAsync("player");

        await Assert.ThrowsAsync<ConflictException>(() => CreateService().DeleteAsync(achievement.Id));
    }

    [Fact]
    public async Task SecretAchievements_AreHiddenUnlessRequested()
    {
        var service = CreateService();
        await service.CreateAsync(new CreateAchievementDto { Name = "Visible", Description = "Shown" });
        await service.CreateAsync(new CreateAchievementDto { Name = "Hidden", Description = "Secret", IsSecret = true });

        Assert.DoesNotContain(await service.GetAllAsync(), a => a.Name == "Hidden");
        Assert.Contains(await service.GetAllAsync(includeSecret: true), a => a.Name == "Hidden");
    }

    [Fact]
    public async Task GetProgress_ReportsEarnedStateAndProgressPerRequirement()
    {
        await TestData.AddUserAsync(_database.Context, "player", totalPoints: 150);
        await TestData.AddStreakAsync(_database.Context, "player", current: 3, lastActivity: DateTime.UtcNow);
        var earned = await AddAchievementAsync(pointsRequired: 100, bonus: 20);
        var combined = await AddAchievementAsync(pointsRequired: 300, streakRequired: 6);
        await CreateService().CheckAndAwardAsync("player");

        var overview = await CreateService().GetProgressAsync("player");

        Assert.Equal(2, overview.TotalCount);
        Assert.Equal(1, overview.EarnedCount);
        Assert.Equal(20, overview.BonusPointsEarned);
        Assert.Equal(0, overview.HiddenCount);

        var first = overview.Achievements[0];
        Assert.Equal(earned.Id, first.Id);
        Assert.True(first.IsEarned);
        Assert.NotNull(first.EarnedAt);
        Assert.Equal(1d, first.Progress);

        var locked = Assert.Single(overview.Achievements, a => a.Id == combined.Id);
        Assert.False(locked.IsEarned);
        Assert.Null(locked.EarnedAt);
        // 170 points after the +20 bonus: 170/300 for points, 3/6 for the streak.
        var points = Assert.Single(locked.Requirements, r => r.Kind == "points");
        Assert.Equal(170, points.Current);
        Assert.Equal(300, points.Required);
        Assert.False(points.IsMet);
        var streak = Assert.Single(locked.Requirements, r => r.Kind == "streak");
        Assert.Equal(3, streak.Current);
        Assert.Equal(6, streak.Required);
        Assert.Equal(Math.Round((170d / 300 + 0.5) / 2, 4), locked.Progress);
    }

    [Fact]
    public async Task GetProgress_CountsUnearnedSecretsWithoutListingThem()
    {
        await TestData.AddUserAsync(_database.Context, "player", totalPoints: 50);
        var service = CreateService();
        await service.CreateAsync(new CreateAchievementDto { Name = "Open", Description = "Shown", PointsRequired = 1_000 });
        await service.CreateAsync(new CreateAchievementDto { Name = "Found", Description = "Secret, earned", PointsRequired = 10, IsSecret = true });
        await service.CreateAsync(new CreateAchievementDto { Name = "Hidden", Description = "Secret, locked", PointsRequired = 5_000, IsSecret = true });
        await CreateService().CheckAndAwardAsync("player");

        var overview = await CreateService().GetProgressAsync("player");

        Assert.Equal(3, overview.TotalCount);
        Assert.Equal(1, overview.HiddenCount);
        Assert.DoesNotContain(overview.Achievements, a => a.Name == "Hidden");
        Assert.True(Assert.Single(overview.Achievements, a => a.Name == "Found").IsEarned);
        Assert.False(Assert.Single(overview.Achievements, a => a.Name == "Open").IsEarned);
    }

    [Fact]
    public async Task GetProgress_ForUserWithNoActivity_ShowsZeroProgress()
    {
        await TestData.AddUserAsync(_database.Context, "newbie");
        await AddAchievementAsync(pointsRequired: 100);

        var overview = await CreateService().GetProgressAsync("newbie");

        var only = Assert.Single(overview.Achievements);
        Assert.Equal(0, overview.EarnedCount);
        Assert.Equal(0d, only.Progress);
        Assert.Equal(0, Assert.Single(only.Requirements).Current);
    }
}
