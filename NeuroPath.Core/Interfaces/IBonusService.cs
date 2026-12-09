using NeuroPath.Core.Models.DTOs.Bonus;

namespace NeuroPath.Core.Interfaces;

/// <summary>Daily spin, login calendar, game combo/boost and mystery chests. All prizes are points or perks, never money.</summary>
public interface IBonusService
{
    Task<BonusStatusDto> GetStatusAsync(string userId);
    Task<SpinResultDto> SpinAsync(string userId);
    Task<DailyRewardResultDto> ClaimDailyAsync(string userId);

    /// <summary>
    /// Called while a game result is being saved (inside its transaction, before SaveChanges):
    /// advances the combo, applies combo/boost bonus points and may open a chest.
    /// </summary>
    Task<GameBonusDto> ApplyGameBonusAsync(string userId, int gamePoints, int exerciseId);
}
