using NeuroPath.Core.Models.Domain.Identity;

namespace NeuroPath.Core.Models.Domain.Gamification;

/// <summary>Per-user state for the daily spin, login calendar, game combo, boost and mystery chests.</summary>
public class BonusState
{
    public int Id { get; set; }
    public string UserId { get; set; } = string.Empty;

    /// <summary>Local (user time zone) day of the last free spin.</summary>
    public DateTime? LastSpinDay { get; set; }

    /// <summary>Last claimed calendar day, 1–7.</summary>
    public int CalendarDay { get; set; }
    public DateTime? LastClaimDay { get; set; }

    /// <summary>Games played back to back; resets after a break.</summary>
    public int Combo { get; set; }
    public DateTime? LastGameAt { get; set; }

    /// <summary>Double points until this UTC time (won on the wheel).</summary>
    public DateTime? BoostUntil { get; set; }

    /// <summary>Chests opened since the last Epic or Legendary one (for the guarantee).</summary>
    public int ChestsSinceEpic { get; set; }
    public DateTime? ChestDay { get; set; }
    public int ChestsToday { get; set; }

    public User User { get; set; } = null!;
}
