namespace NeuroPath.Core.Models.DTOs.Bonus;

public static class SpinPrizeKinds
{
    public const string Points = "points";
    public const string Freeze = "freeze";
    public const string Boost = "boost";
}

public record SpinPrizeDto(string Label, string Kind, int Amount, int ChancePercent);

public record ChestTierDto(string Rarity, int MinPoints, int MaxPoints, int ChancePercent);

public class BonusStatusDto
{
    public bool SpinAvailable { get; set; }
    public DateTime NextSpinAt { get; set; }
    public List<SpinPrizeDto> Wheel { get; set; } = [];

    public int[] CalendarRewards { get; set; } = [];
    /// <summary>The calendar day the next claim pays out (1–7).</summary>
    public int CalendarDay { get; set; }
    public bool ClaimedToday { get; set; }

    public decimal ComboMultiplier { get; set; }
    public decimal NextComboMultiplier { get; set; }
    public DateTime? ComboExpiresAt { get; set; }
    public DateTime? BoostUntil { get; set; }

    public int ChestsUntilEpic { get; set; }
    public int ChestsLeftToday { get; set; }
    public List<ChestTierDto> ChestOdds { get; set; } = [];
    public int Balance { get; set; }
}

public class SpinResultDto
{
    public int Index { get; set; }
    public string Label { get; set; } = string.Empty;
    public string Kind { get; set; } = string.Empty;
    public int Amount { get; set; }
    public int Balance { get; set; }
}

public class DailyRewardResultDto
{
    public int Day { get; set; }
    public int Points { get; set; }
    public int Balance { get; set; }
}

public class ChestDto
{
    public string Rarity { get; set; } = string.Empty;
    public int Points { get; set; }
    public bool Guaranteed { get; set; }
}

public class GameBonusDto
{
    public decimal ComboMultiplier { get; set; } = 1m;
    public int Combo { get; set; }
    public bool BoostActive { get; set; }
    /// <summary>Extra points from the combo and boost, on top of the game's own points.</summary>
    public int BonusPoints { get; set; }
    public ChestDto? Chest { get; set; }
    public int ChestsUntilEpic { get; set; }
}
