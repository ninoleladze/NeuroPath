using NeuroPath.Core.Enums;
using NeuroPath.Core.Models.DTOs.Admin;

namespace NeuroPath.Core.Interfaces;

public interface IWeeklyChallengeService
{
    Task<List<WeeklyChallengeDto>> GetAllAsync();
    /// <summary>Every challenge for the admin screen, including inactive and ended ones.</summary>
    Task<List<WeeklyChallengeDto>> GetAdminListAsync(ChallengeListFilter filter = ChallengeListFilter.Current, int page = 1, int pageSize = 20);
    Task<WeeklyChallengeDto?> GetByIdAsync(int id);
    /// <summary>Challenges the user joined, newest first, with their progress.</summary>
    Task<List<MyChallengeDto>> GetMineAsync(string userId, int take = 12);
    Task<WeeklyChallengeDto> CreateAsync(CreateWeeklyChallengeDto dto);
    Task<WeeklyChallengeDto?> UpdateAsync(int id, CreateWeeklyChallengeDto dto);
    Task<bool> SetActiveAsync(int id, bool isActive);
    Task<bool> JoinAsync(int challengeId, string userId);
    Task<bool> JoinAsTeamAsync(int challengeId, int teamId, string requestingUserId);
    Task<List<ChallengeLeaderboardEntryDto>> GetLeaderboardAsync(int challengeId);
    /// <summary>Teams entered in a team challenge, best first (top 50, archived teams hidden).</summary>
    Task<List<TeamChallengeStandingDto>> GetTeamStandingsAsync(int challengeId);
    /// <summary>Team challenge entries of every active team the user belongs to, newest challenge first.</summary>
    Task<List<MyTeamChallengeDto>> GetMyTeamEntriesAsync(string userId);
    /// <summary>Every challenge entry of one team (last 30, newest challenge first), with its place in each challenge.</summary>
    Task<List<TeamChallengeEntryDto>> GetTeamEntriesAsync(int teamId);
}
