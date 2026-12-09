using System.Net;
using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Interfaces;
using NeuroPath.Core.Models.Domain.Gamification;
using NeuroPath.Core.Models.DTOs.Bonus;
using NeuroPath.Core.Services;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

/// <summary>Returns the queued numbers in order, then 0.</summary>
internal sealed class ScriptedRandom(params int[] values) : IRandomSource
{
    private readonly Queue<int> _values = new(values);
    public int Next(int maxExclusive) => _values.Count > 0 ? Math.Min(_values.Dequeue(), maxExclusive - 1) : 0;
}

public class BonusServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();
    private static DateTime Today => DateTime.UtcNow.Date;

    public void Dispose() => _database.Dispose();

    private BonusService CreateService(params int[] rolls)
        => new(_database.Context, new ProgressionService(_database.Context), new ScriptedRandom(rolls));

    private async Task<BonusState> SetStateAsync(Action<BonusState> change)
    {
        var state = new BonusState { UserId = "player" };
        change(state);
        _database.Context.BonusStates.Add(state);
        await _database.Context.SaveChangesAsync();
        return state;
    }

    private async Task<int> BalanceAsync()
    {
        await using var check = _database.NewContext();
        return (await check.Users.SingleAsync(u => u.Id == "player")).CurrentBalance;
    }

    // ---- Spin ----

    [Fact]
    public async Task Spin_OnlyOncePerDay()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        var service = CreateService();

        await service.SpinAsync("player");

        await Assert.ThrowsAsync<BusinessRuleException>(() => service.SpinAsync("player"));
        Assert.False((await service.GetStatusAsync("player")).SpinAvailable);
    }

    [Fact]
    public async Task Spin_JackpotSegment_Pays500()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        // Segments weigh 30, 7, 25, 8, 18, 2, 10: a roll of 88 lands on the jackpot (index 5).
        var result = await CreateService(88).SpinAsync("player");

        Assert.Equal(5, result.Index);
        Assert.Equal(500, result.Amount);
        Assert.Equal(500, result.Balance);
        await using var check = _database.NewContext();
        Assert.Equal(PointSource.Spin, (await check.PointTransactions.SingleAsync()).Source);
    }

    [Fact]
    public async Task Spin_Boost_GivesAnHourOfDoublePoints()
    {
        await TestData.AddUserAsync(_database.Context, "player");

        var result = await CreateService(30).SpinAsync("player");

        Assert.Equal(SpinPrizeKinds.Boost, result.Kind);
        var status = await CreateService().GetStatusAsync("player");
        Assert.NotNull(status.BoostUntil);
        Assert.InRange(status.BoostUntil.Value, DateTime.UtcNow.AddMinutes(59), DateTime.UtcNow.AddMinutes(61));
    }

    [Fact]
    public async Task Spin_Freeze_AddsAStreakFreeze()
    {
        await TestData.AddUserAsync(_database.Context, "player");

        var result = await CreateService(62).SpinAsync("player");

        Assert.Equal(SpinPrizeKinds.Freeze, result.Kind);
        await using var check = _database.NewContext();
        Assert.Equal(1, (await check.Streaks.SingleAsync(s => s.UserId == "player")).StreakFreezeCount);
    }

    [Fact]
    public void Wheel_And_ChestOdds_AddUpTo100()
    {
        Assert.Equal(100, BonusService.Wheel.Sum(p => p.ChancePercent));
        Assert.Equal(100, BonusService.ChestTiers.Sum(t => t.ChancePercent));
    }

    // ---- Login calendar ----

    [Fact]
    public async Task Calendar_FirstClaimIsDayOne_AndOnlyOncePerDay()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        var service = CreateService();

        var claim = await service.ClaimDailyAsync("player");

        Assert.Equal(1, claim.Day);
        Assert.Equal(20, claim.Points);
        await Assert.ThrowsAsync<BusinessRuleException>(() => service.ClaimDailyAsync("player"));
        Assert.Equal(20, await BalanceAsync());
    }

    [Fact]
    public async Task Calendar_ClaimingDaily_ReachesTheDaySevenPrize_ThenStartsOver()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        var state = await SetStateAsync(s => { s.CalendarDay = 6; s.LastClaimDay = Today.AddDays(-1); });

        var claim = await CreateService().ClaimDailyAsync("player");
        Assert.Equal(7, claim.Day);
        Assert.Equal(250, claim.Points);

        await using (var ctx = _database.NewContext())
            await ctx.BonusStates.Where(s => s.Id == state.Id).ExecuteUpdateAsync(s => s.SetProperty(x => x.LastClaimDay, Today.AddDays(-1)));
        Assert.Equal(1, (await CreateService().ClaimDailyAsync("player")).Day);
    }

    [Fact]
    public async Task Calendar_MissingADay_ResetsToDayOne()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await SetStateAsync(s => { s.CalendarDay = 5; s.LastClaimDay = Today.AddDays(-2); });

        Assert.Equal(1, (await CreateService().GetStatusAsync("player")).CalendarDay);
        Assert.Equal(1, (await CreateService().ClaimDailyAsync("player")).Day);
    }

    // ---- Games: combo, boost, chests ----

    [Fact]
    public async Task Games_BackToBack_RaiseTheComboMultiplier()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        var service = CreateService();

        var first = await service.ApplyGameBonusAsync("player", 100, 1);
        await _database.Context.SaveChangesAsync();
        var second = await service.ApplyGameBonusAsync("player", 100, 1);
        await _database.Context.SaveChangesAsync();
        var third = await service.ApplyGameBonusAsync("player", 100, 1);
        await _database.Context.SaveChangesAsync();

        Assert.Equal(1m, first.ComboMultiplier);
        Assert.Equal(0, first.BonusPoints);
        Assert.Equal(1.2m, second.ComboMultiplier);
        Assert.Equal(20, second.BonusPoints);
        Assert.Equal(1.4m, third.ComboMultiplier);
        Assert.Equal(40, third.BonusPoints);
        Assert.Equal(2m, BonusService.MultiplierFor(50));
    }

    [Fact]
    public async Task Games_AfterABreak_ComboStartsOver()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await SetStateAsync(s => { s.Combo = 4; s.LastGameAt = DateTime.UtcNow.AddMinutes(-11); });

        var result = await CreateService().ApplyGameBonusAsync("player", 100, 1);

        Assert.Equal(1, result.Combo);
        Assert.Equal(1m, result.ComboMultiplier);
    }

    [Fact]
    public async Task Games_WithBoost_DoubleThePoints()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await SetStateAsync(s => s.BoostUntil = DateTime.UtcNow.AddMinutes(30));

        var result = await CreateService().ApplyGameBonusAsync("player", 80, 1);

        Assert.True(result.BoostActive);
        Assert.Equal(80, result.BonusPoints);
    }

    [Fact]
    public async Task Games_OpenAChest_AndPayItOut()
    {
        await TestData.AddUserAsync(_database.Context, "player");

        // Tier roll 0 → Common; amount roll 3 → 5 + 3 points.
        var result = await CreateService(0, 3).ApplyGameBonusAsync("player", 50, 1);
        await _database.Context.SaveChangesAsync();

        Assert.NotNull(result.Chest);
        Assert.Equal("Common", result.Chest.Rarity);
        Assert.Equal(8, result.Chest.Points);
        Assert.Equal(BonusService.EpicGuarantee - 1, result.ChestsUntilEpic);
        Assert.Equal(8, await BalanceAsync());
    }

    [Fact]
    public async Task Games_TenthChestWithoutEpic_IsGuaranteedEpic()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await SetStateAsync(s => s.ChestsSinceEpic = BonusService.EpicGuarantee - 1);

        var result = await CreateService(0, 0).ApplyGameBonusAsync("player", 50, 1);

        Assert.Equal("Epic", result.Chest!.Rarity);
        Assert.True(result.Chest.Guaranteed);
        Assert.InRange(result.Chest.Points, 60, 100);
        Assert.Equal(BonusService.EpicGuarantee, result.ChestsUntilEpic);
    }

    [Fact]
    public async Task Games_AfterTheDailyChestLimit_GiveNoChest()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await SetStateAsync(s => { s.ChestDay = Today; s.ChestsToday = BonusService.DailyChestLimit; });

        var result = await CreateService().ApplyGameBonusAsync("player", 50, 1);

        Assert.Null(result.Chest);
    }

    [Fact]
    public async Task Games_WithoutPoints_PayNothing_ButKeepTheCombo()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await SetStateAsync(s => { s.Combo = 2; s.LastGameAt = DateTime.UtcNow.AddMinutes(-1); s.BoostUntil = DateTime.UtcNow.AddMinutes(10); });

        var result = await CreateService().ApplyGameBonusAsync("player", 0, 1);
        await _database.Context.SaveChangesAsync();

        Assert.Equal(3, result.Combo);
        Assert.Equal(0, result.BonusPoints);
        Assert.Null(result.Chest);
        Assert.Equal(0, await BalanceAsync());
    }
}

public class GameSaveBonusTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    [Fact]
    public async Task SavingAGame_ReturnsTheBonus_AndPaysTheChest()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        var exercise = await TestData.AddExerciseAsync(_database.Context, points: 100);
        var progression = new ProgressionService(_database.Context);
        var bonus = new BonusService(_database.Context, progression, new ScriptedRandom(0, 0));
        var service = new DailySessionService(_database.Context, progression,
            new AchievementService(_database.Context, _database.Cache, progression),
            Microsoft.Extensions.Options.Options.Create(new NeuroPath.Core.Settings.GamificationSettings()), bonus);
        var session = await service.StartSessionAsync(new NeuroPath.Core.Models.DTOs.Training.CreateDailySessionDto { SessionDate = DateTime.UtcNow }, "player");

        var result = await service.AddExerciseLogAsync(session.Id, new NeuroPath.Core.Models.DTOs.Training.CreateUserExerciseLogDto
        {
            ExerciseId = exercise.Id, Score = 100, DurationSeconds = 600, AccuracyPercent = 100,
        }, "player");

        Assert.NotNull(result!.Bonus);
        Assert.Equal("Common", result.Bonus.Chest!.Rarity);
        await using var check = _database.NewContext();
        var user = await check.Users.SingleAsync(u => u.Id == "player");
        Assert.Equal(result.PointsAwarded + result.Bonus.Chest.Points, user.CurrentBalance);
    }
}

public class BonusEndpointTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task BonusEndpoints_RequireSignIn()
    {
        var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/bonus")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync("/api/bonus/spin", null)).StatusCode);
    }
}
