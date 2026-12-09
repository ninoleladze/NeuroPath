using NeuroPath.Core.Models.DTOs.Gamification;

namespace NeuroPath.Core.Interfaces;

public interface ILeaderboardService
{
    Task<List<LeaderboardEntryDto>> GetLeaderboardAsync(string period = "weekly");
    Task RefreshLeaderboardAsync(string period);

    /// <summary>The #1 player on every game and quiz, plus the caller's own rank on each.</summary>
    Task<ChampionsDto> GetChampionsAsync(string period, string? userId = null);
    Task<BoardDto?> GetGameBoardAsync(int exerciseId, string period, string? userId = null);
    Task<BoardDto?> GetQuizBoardAsync(int quizId, string period, string? userId = null);
    Task<StreakBoardDto> GetStreakBoardAsync();
}
