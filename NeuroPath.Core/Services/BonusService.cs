using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Common;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Interfaces;
using NeuroPath.Core.Models.Domain.Gamification;
using NeuroPath.Core.Models.DTOs.Bonus;

namespace NeuroPath.Core.Services;

public class BonusService : IBonusService
{
    /// <summary>Wheel segments in drawing order. Chances add up to 100 and are shown to players as-is.</summary>
    public static readonly IReadOnlyList<SpinPrizeDto> Wheel =
    [
        new("10 points", SpinPrizeKinds.Points, 10, 30),
        new("2x boost · 1h", SpinPrizeKinds.Boost, 60, 7),
        new("25 points", SpinPrizeKinds.Points, 25, 25),
        new("Streak freeze", SpinPrizeKinds.Freeze, 1, 8),
        new("50 points", SpinPrizeKinds.Points, 50, 18),
        new("JACKPOT 500", SpinPrizeKinds.Points, 500, 2),
        new("100 points", SpinPrizeKinds.Points, 100, 10),
    ];

    /// <summary>Points for calendar days 1–7; missing a day starts over at day 1.</summary>
    public static readonly int[] CalendarRewards = [20, 30, 40, 60, 80, 120, 250];

    public static readonly IReadOnlyList<ChestTierDto> ChestTiers =
    [
        new("Common", 5, 15, 60),
        new("Rare", 20, 40, 28),
        new("Epic", 60, 100, 10),
        new("Legendary", 200, 300, 2),
    ];

    /// <summary>The 10th chest without an Epic or better is always at least Epic.</summary>
    public const int EpicGuarantee = 10;
    public const int DailyChestLimit = 10;
    public static readonly TimeSpan ComboWindow = TimeSpan.FromMinutes(10);
    public const decimal ComboStep = 0.2m;
    public const decimal MaxComboMultiplier = 2m;

    private readonly INeuroPathDbContext _db;
    private readonly IProgressionService _progression;
    private readonly IRandomSource _random;

    public BonusService(INeuroPathDbContext db, IProgressionService progression, IRandomSource random)
    {
        _db = db;
        _progression = progression;
        _random = random;
    }

    public static decimal MultiplierFor(int combo) => Math.Min(MaxComboMultiplier, 1m + ComboStep * Math.Max(0, combo - 1));

    public async Task<BonusStatusDto> GetStatusAsync(string userId)
    {
        var now = DateTime.UtcNow;
        var zone = await _progression.GetTimeZoneAsync(userId);
        var today = UserTime.LocalDate(now, zone);
        var state = await _db.BonusStates.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId) ?? new BonusState();

        var comboAlive = state.LastGameAt.HasValue && now - state.LastGameAt.Value <= ComboWindow && state.Combo > 0;
        var chestsToday = state.ChestDay == today ? state.ChestsToday : 0;

        return new BonusStatusDto
        {
            SpinAvailable = state.LastSpinDay != today,
            NextSpinAt = UserTime.StartOfLocalDayUtc(now, zone).AddDays(1),
            Wheel = [.. Wheel],
            CalendarRewards = CalendarRewards,
            CalendarDay = NextCalendarDay(state, today),
            ClaimedToday = state.LastClaimDay == today,
            ComboMultiplier = comboAlive ? MultiplierFor(state.Combo) : 1m,
            NextComboMultiplier = MultiplierFor(comboAlive ? state.Combo + 1 : 1),
            ComboExpiresAt = comboAlive ? state.LastGameAt!.Value + ComboWindow : null,
            BoostUntil = state.BoostUntil > now ? state.BoostUntil : null,
            ChestsUntilEpic = EpicGuarantee - state.ChestsSinceEpic,
            ChestsLeftToday = Math.Max(0, DailyChestLimit - chestsToday),
            ChestOdds = [.. ChestTiers],
            Balance = await BalanceAsync(userId),
        };
    }

    public async Task<SpinResultDto> SpinAsync(string userId)
    {
        var now = DateTime.UtcNow;
        var today = UserTime.LocalDate(now, await _progression.GetTimeZoneAsync(userId));
        await EnsureStateAsync(userId);

        // Claim today's spin atomically so a double click can't spin twice.
        var claimed = await _db.BonusStates
            .Where(s => s.UserId == userId && (s.LastSpinDay == null || s.LastSpinDay != today))
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.LastSpinDay, today));
        if (claimed == 0) throw new BusinessRuleException("You've already used today's free spin. Come back tomorrow!");

        var index = Draw(Wheel.Select(p => p.ChancePercent).ToList());
        var prize = Wheel[index];

        switch (prize.Kind)
        {
            case SpinPrizeKinds.Points:
                await _progression.AwardPointsAsync(userId, prize.Amount, PointSource.Spin);
                break;
            case SpinPrizeKinds.Freeze:
                var streak = await _db.Streaks.FirstOrDefaultAsync(s => s.UserId == userId);
                if (streak == null) _db.Streaks.Add(new Streak { UserId = userId, LastActivityDate = now, StreakFreezeCount = 1 });
                else streak.StreakFreezeCount++;
                break;
            case SpinPrizeKinds.Boost:
                var state = await _db.BonusStates.FirstAsync(s => s.UserId == userId);
                var from = state.BoostUntil > now ? state.BoostUntil.Value : now;
                state.BoostUntil = from.AddMinutes(prize.Amount);
                break;
        }

        await _db.SaveChangesAsync();
        return new SpinResultDto { Index = index, Label = prize.Label, Kind = prize.Kind, Amount = prize.Amount, Balance = await BalanceAsync(userId) };
    }

    public async Task<DailyRewardResultDto> ClaimDailyAsync(string userId)
    {
        var today = UserTime.LocalDate(DateTime.UtcNow, await _progression.GetTimeZoneAsync(userId));
        await EnsureStateAsync(userId);

        var state = await _db.BonusStates.AsNoTracking().FirstAsync(s => s.UserId == userId);
        var day = NextCalendarDay(state, today);

        var claimed = await _db.BonusStates
            .Where(s => s.UserId == userId && (s.LastClaimDay == null || s.LastClaimDay != today))
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.LastClaimDay, today).SetProperty(x => x.CalendarDay, day));
        if (claimed == 0) throw new BusinessRuleException("Today's reward is already claimed. Come back tomorrow for the next one!");

        var points = CalendarRewards[day - 1];
        await _progression.AwardPointsAsync(userId, points, PointSource.DailyReward, day);
        await _db.SaveChangesAsync();
        return new DailyRewardResultDto { Day = day, Points = points, Balance = await BalanceAsync(userId) };
    }

    public async Task<GameBonusDto> ApplyGameBonusAsync(string userId, int gamePoints, int exerciseId)
    {
        var now = DateTime.UtcNow;
        var today = UserTime.LocalDate(now, await _progression.GetTimeZoneAsync(userId));

        var state = await _db.BonusStates.FirstOrDefaultAsync(s => s.UserId == userId);
        if (state == null)
        {
            state = new BonusState { UserId = userId };
            _db.BonusStates.Add(state);
        }

        state.Combo = state.LastGameAt.HasValue && now - state.LastGameAt.Value <= ComboWindow ? state.Combo + 1 : 1;
        state.LastGameAt = now;

        var result = new GameBonusDto
        {
            Combo = state.Combo,
            ComboMultiplier = MultiplierFor(state.Combo),
            BoostActive = state.BoostUntil > now,
        };

        // No points (daily cap reached or 0% accuracy): the combo still counts, but nothing is paid out.
        if (gamePoints > 0)
        {
            var bonus = (int)Math.Round(gamePoints * (result.ComboMultiplier - 1m), MidpointRounding.AwayFromZero);
            if (result.BoostActive) bonus += gamePoints;
            if (bonus > 0) await _progression.AwardPointsAsync(userId, bonus, PointSource.Combo, exerciseId);
            result.BonusPoints = bonus;

            if (state.ChestDay != today)
            {
                state.ChestDay = today;
                state.ChestsToday = 0;
            }
            if (state.ChestsToday < DailyChestLimit)
            {
                result.Chest = OpenChest(state);
                state.ChestsToday++;
                await _progression.AwardPointsAsync(userId, result.Chest.Points, PointSource.Chest, exerciseId);
            }
        }

        result.ChestsUntilEpic = EpicGuarantee - state.ChestsSinceEpic;
        return result;
    }

    private ChestDto OpenChest(BonusState state)
    {
        var guaranteed = state.ChestsSinceEpic >= EpicGuarantee - 1;
        var tierIndex = Draw(ChestTiers.Select(t => t.ChancePercent).ToList());
        if (guaranteed && tierIndex < 2) tierIndex = 2;

        var tier = ChestTiers[tierIndex];
        state.ChestsSinceEpic = tierIndex >= 2 ? 0 : state.ChestsSinceEpic + 1;
        return new ChestDto
        {
            Rarity = tier.Rarity,
            Points = tier.MinPoints + _random.Next(tier.MaxPoints - tier.MinPoints + 1),
            Guaranteed = guaranteed && tierIndex == 2,
        };
    }

    /// <summary>Weighted draw: picks index i with probability weights[i] / sum.</summary>
    private int Draw(IReadOnlyList<int> weights)
    {
        var roll = _random.Next(weights.Sum());
        for (var i = 0; i < weights.Count; i++)
        {
            if (roll < weights[i]) return i;
            roll -= weights[i];
        }
        return weights.Count - 1;
    }

    private static int NextCalendarDay(BonusState state, DateTime today)
    {
        if (state.LastClaimDay == today) return state.CalendarDay;
        if (state.LastClaimDay == today.AddDays(-1)) return state.CalendarDay % CalendarRewards.Length + 1;
        return 1;
    }

    private async Task EnsureStateAsync(string userId)
    {
        if (await _db.BonusStates.AnyAsync(s => s.UserId == userId)) return;
        _db.BonusStates.Add(new BonusState { UserId = userId });
        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // Created by a parallel request; the unique index on UserId kept it to one row.
            foreach (var entry in _db.ChangeTracker.Entries<BonusState>().Where(e => e.State == EntityState.Added).ToList())
                entry.State = EntityState.Detached;
        }
    }

    private Task<int> BalanceAsync(string userId)
        => _db.Users.Where(u => u.Id == userId).Select(u => u.CurrentBalance).FirstAsync();
}
