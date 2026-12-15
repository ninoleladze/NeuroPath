using NeuroPath.Core.Models.DTOs.Gamification;

namespace NeuroPath.Core.Interfaces;

public interface IAchievementService
{
    Task<List<AchievementDto>> GetAllAsync(bool includeSecret = false);
    Task<List<UserAchievementDto>> GetUserAchievementsAsync(string userId);

    /// <summary>Every achievement the user may see, with earned state and progress. Unearned secret ones are only counted.</summary>
    Task<AchievementOverviewDto> GetProgressAsync(string userId);
    Task<AchievementDto> CreateAsync(CreateAchievementDto dto);
    Task<AchievementDto?> UpdateAsync(int id, CreateAchievementDto dto);
    Task<bool> DeleteAsync(int id);
    Task<List<UserAchievementDto>> CheckAndAwardAsync(string userId);
}
