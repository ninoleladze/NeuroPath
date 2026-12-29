using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Common;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Interfaces;
using NeuroPath.Core.Models.Domain.Challenges;
using NeuroPath.Core.Models.DTOs.Admin;

namespace NeuroPath.Core.Services;

public class WeeklyChallengeService : IWeeklyChallengeService
{
    private readonly INeuroPathDbContext _db;

    public WeeklyChallengeService(INeuroPathDbContext db) => _db = db;

    /// <summary>One projection for every place that returns a challenge, so the fields never drift apart.</summary>
    private static readonly Expression<Func<WeeklyChallenge, WeeklyChallengeDto>> ToDto = c => new WeeklyChallengeDto
    {
        Id = c.Id,
        Title = c.Title,
        Description = c.Description,
        StartDate = c.StartDate,
        EndDate = c.EndDate,
        TargetExerciseCount = c.TargetExerciseCount,
        TargetPoints = c.TargetPoints,
        TargetAccuracy = c.TargetAccuracy,
        BonusPoints = c.BonusPoints,
        MaxParticipants = c.MaxParticipants,
        IsActive = c.IsActive,
        IsTeamChallenge = c.IsTeamChallenge,
        ImageUrl = c.ImageUrl,
        ParticipantCount = c.IsTeamChallenge ? c.TeamChallengeEntries.Count : c.UserChallenges.Count,
        CompletedCount = c.IsTeamChallenge
            ? c.TeamChallengeEntries.Count(e => e.Status == ChallengeStatus.Completed)
            : c.UserChallenges.Count(uc => uc.Status == ChallengeStatus.Completed)
    };

    public async Task<List<WeeklyChallengeDto>> GetAllAsync()
    {
        var now = DateTime.UtcNow;
        return await _db.WeeklyChallenges.AsNoTracking()
            .Where(c => c.IsActive && c.EndDate >= now)
            .OrderBy(c => c.StartDate)
            .Select(ToDto)
            .ToListAsync();
    }

    public async Task<List<WeeklyChallengeDto>> GetAdminListAsync(ChallengeListFilter filter = ChallengeListFilter.Current, int page = 1, int pageSize = 20)
    {
        var (skip, take) = Paging.Normalize(page, pageSize);
        var now = DateTime.UtcNow;
        var query = _db.WeeklyChallenges.AsNoTracking();

        query = filter switch
        {
            ChallengeListFilter.Current => query.Where(c => c.IsActive && c.EndDate >= now),
            ChallengeListFilter.Ended => query.Where(c => c.IsActive && c.EndDate < now),
            ChallengeListFilter.Inactive => query.Where(c => !c.IsActive),
            _ => query
        };

        // Current challenges read best soonest-first; history reads best newest-first.
        query = filter == ChallengeListFilter.Current
            ? query.OrderBy(c => c.StartDate).ThenBy(c => c.Id)
            : query.OrderByDescending(c => c.StartDate).ThenByDescending(c => c.Id);

        return await query.Skip(skip).Take(take).Select(ToDto).ToListAsync();
    }

    public async Task<WeeklyChallengeDto?> GetByIdAsync(int id)
        => await _db.WeeklyChallenges.AsNoTracking()
            .Where(c => c.Id == id)
            .Select(ToDto)
            .FirstOrDefaultAsync();

    public async Task<List<MyChallengeDto>> GetMineAsync(string userId, int take = 12)
    {
        var rows = await _db.UserChallenges.AsNoTracking()
            .Where(uc => uc.UserId == userId)
            .OrderByDescending(uc => uc.WeeklyChallenge.EndDate)
            .Take(Math.Clamp(take, 1, 50))
            .Select(uc => new { uc.WeeklyChallengeId, uc.JoinedAt, uc.CompletedExercises, uc.EarnedPoints, uc.CurrentAccuracy, uc.Status, uc.CompletedAt })
            .ToListAsync();
        if (rows.Count == 0) return new List<MyChallengeDto>();

        var ids = rows.Select(r => r.WeeklyChallengeId).ToList();
        var challenges = await _db.WeeklyChallenges.AsNoTracking()
            .Where(c => ids.Contains(c.Id))
            .Select(ToDto)
            .ToDictionaryAsync(c => c.Id);

        return rows.Where(r => challenges.ContainsKey(r.WeeklyChallengeId)).Select(r => new MyChallengeDto
        {
            Challenge = challenges[r.WeeklyChallengeId],
            JoinedAt = r.JoinedAt,
            CompletedExercises = r.CompletedExercises,
            EarnedPoints = r.EarnedPoints,
            CurrentAccuracy = Math.Round(r.CurrentAccuracy, 1),
            Status = r.Status.ToString(),
            CompletedAt = r.CompletedAt
        }).ToList();
    }

    public async Task<WeeklyChallengeDto> CreateAsync(CreateWeeklyChallengeDto dto)
    {
        var challenge = new WeeklyChallenge();
        Apply(challenge, dto);
        _db.WeeklyChallenges.Add(challenge);
        await _db.SaveChangesAsync();
        return (await GetByIdAsync(challenge.Id))!;
    }

    public async Task<WeeklyChallengeDto?> UpdateAsync(int id, CreateWeeklyChallengeDto dto)
    {
        var challenge = await _db.WeeklyChallenges.FirstOrDefaultAsync(c => c.Id == id);
        if (challenge == null) return null;
        if (challenge.IsTeamChallenge != dto.IsTeamChallenge
            && await _db.WeeklyChallenges.AnyAsync(c => c.Id == id && (c.UserChallenges.Any() || c.TeamChallengeEntries.Any())))
            throw new BusinessRuleException("The challenge type cannot change after participants have joined.");

        Apply(challenge, dto);
        await _db.SaveChangesAsync();
        return await GetByIdAsync(id);
    }

    public async Task<bool> SetActiveAsync(int id, bool isActive)
        => await _db.WeeklyChallenges.Where(c => c.Id == id)
            .ExecuteUpdateAsync(s => s.SetProperty(c => c.IsActive, isActive)) > 0;

    public async Task<bool> JoinAsync(int challengeId, string userId)
    {
        var challenge = await LoadJoinableAsync(challengeId);
        if (challenge.IsTeamChallenge)
            throw new BusinessRuleException("This is a team challenge. Join it through your team.");
        if (await _db.UserChallenges.AnyAsync(x => x.UserId == userId && x.WeeklyChallengeId == challengeId))
            return false;
        if (challenge.MaxParticipants.HasValue
            && await _db.UserChallenges.CountAsync(x => x.WeeklyChallengeId == challengeId) >= challenge.MaxParticipants)
            throw new BusinessRuleException("This challenge is full.");

        _db.UserChallenges.Add(new UserChallenge { UserId = userId, WeeklyChallengeId = challengeId });
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<bool> JoinAsTeamAsync(int challengeId, int teamId, string requestingUserId)
    {
        var challenge = await LoadJoinableAsync(challengeId);
        if (!challenge.IsTeamChallenge)
            throw new BusinessRuleException("This challenge is for individual participants.");

        var canEnroll = await _db.TeamMembers.AnyAsync(m => m.TeamId == teamId && m.UserId == requestingUserId
            && (m.Role == TeamRole.Leader || m.Role == TeamRole.CoLeader) && m.Team.IsActive);
        if (!canEnroll)
            throw new ForbiddenException("Only an active team's leader or co-leader can enroll the team.");

        if (await _db.TeamChallengeEntries.AnyAsync(x => x.TeamId == teamId && x.WeeklyChallengeId == challengeId))
            return false;
        if (challenge.MaxParticipants.HasValue
            && await _db.TeamChallengeEntries.CountAsync(x => x.WeeklyChallengeId == challengeId) >= challenge.MaxParticipants)
            throw new BusinessRuleException("This challenge is full.");

        _db.TeamChallengeEntries.Add(new TeamChallengeEntry { TeamId = teamId, WeeklyChallengeId = challengeId });
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<List<ChallengeLeaderboardEntryDto>> GetLeaderboardAsync(int challengeId)
    {
        var rows = await _db.UserChallenges.AsNoTracking()
            .Where(uc => uc.WeeklyChallengeId == challengeId
                && uc.User.IsActive && !uc.User.IsBlocked
                && (uc.User.UserSettings == null || uc.User.UserSettings.ShowOnLeaderboard))
            .OrderByDescending(uc => uc.EarnedPoints).ThenBy(uc => uc.CompletedAt ?? DateTime.MaxValue)
            .Take(50)
            .Select(uc => new { uc.UserId, UserName = uc.User.UserName, uc.EarnedPoints, uc.CompletedExercises, uc.Status })
            .ToListAsync();

        return rows.Select((r, i) => new ChallengeLeaderboardEntryDto
        {
            Rank = i + 1,
            UserId = r.UserId,
            UserName = r.UserName ?? string.Empty,
            EarnedPoints = r.EarnedPoints,
            CompletedExercises = r.CompletedExercises,
            Status = r.Status.ToString()
        }).ToList();
    }

    public async Task<List<TeamChallengeStandingDto>> GetTeamStandingsAsync(int challengeId)
    {
        var rows = await _db.TeamChallengeEntries.AsNoTracking()
            .Where(e => e.WeeklyChallengeId == challengeId && e.Team.IsActive)
            .OrderByDescending(e => e.TotalPoints).ThenBy(e => e.CompletedAt ?? DateTime.MaxValue).ThenBy(e => e.JoinedAt)
            .Take(50)
            .Select(e => new
            {
                e.TeamId, e.Team.Name, MemberCount = e.Team.TeamMembers.Count,
                e.TotalPoints, e.Status, e.JoinedAt, e.CompletedAt
            })
            .ToListAsync();

        return rows.Select((r, i) => new TeamChallengeStandingDto
        {
            Rank = i + 1,
            TeamId = r.TeamId,
            TeamName = r.Name,
            MemberCount = r.MemberCount,
            TotalPoints = r.TotalPoints,
            Status = r.Status.ToString(),
            JoinedAt = r.JoinedAt,
            CompletedAt = r.CompletedAt
        }).ToList();
    }

    public async Task<List<MyTeamChallengeDto>> GetMyTeamEntriesAsync(string userId)
    {
        // A plain join (not SelectMany over a navigation) so it translates without APPLY on every provider.
        var rows = await _db.TeamChallengeEntries.AsNoTracking()
            .Join(_db.TeamMembers.Where(m => m.UserId == userId && m.Team.IsActive),
                e => e.TeamId, m => m.TeamId,
                (e, m) => new
                {
                    e.WeeklyChallengeId, e.TeamId, TeamName = m.Team.Name, m.Role,
                    e.TotalPoints, e.Status, e.JoinedAt, e.CompletedAt,
                    e.WeeklyChallenge.Title, e.WeeklyChallenge.StartDate, e.WeeklyChallenge.EndDate
                })
            .OrderByDescending(r => r.EndDate).ThenBy(r => r.TeamName)
            .Take(50)
            .ToListAsync();

        return rows.Select(r => new MyTeamChallengeDto
        {
            ChallengeId = r.WeeklyChallengeId,
            ChallengeTitle = r.Title,
            StartDate = r.StartDate,
            EndDate = r.EndDate,
            TeamId = r.TeamId,
            TeamName = r.TeamName,
            MyRole = r.Role,
            TotalPoints = r.TotalPoints,
            Status = r.Status.ToString(),
            JoinedAt = r.JoinedAt,
            CompletedAt = r.CompletedAt
        }).ToList();
    }

    public async Task<List<TeamChallengeEntryDto>> GetTeamEntriesAsync(int teamId)
    {
        return await _db.TeamChallengeEntries.AsNoTracking()
            .Where(e => e.TeamId == teamId)
            .OrderByDescending(e => e.WeeklyChallenge.EndDate)
            .Take(30)
            .Select(e => new TeamChallengeEntryDto
            {
                ChallengeId = e.WeeklyChallengeId,
                ChallengeTitle = e.WeeklyChallenge.Title,
                StartDate = e.WeeklyChallenge.StartDate,
                EndDate = e.WeeklyChallenge.EndDate,
                TargetPoints = e.WeeklyChallenge.TargetPoints,
                BonusPoints = e.WeeklyChallenge.BonusPoints,
                TotalPoints = e.TotalPoints,
                Status = e.Status.ToString(),
                JoinedAt = e.JoinedAt,
                CompletedAt = e.CompletedAt,
                Rank = _db.TeamChallengeEntries.Count(o => o.WeeklyChallengeId == e.WeeklyChallengeId && o.Team.IsActive && o.TotalPoints > e.TotalPoints) + 1,
                TeamCount = _db.TeamChallengeEntries.Count(o => o.WeeklyChallengeId == e.WeeklyChallengeId && o.Team.IsActive)
            })
            .ToListAsync();
    }

    private async Task<WeeklyChallenge> LoadJoinableAsync(int challengeId)
    {
        var challenge = await _db.WeeklyChallenges.AsNoTracking().FirstOrDefaultAsync(c => c.Id == challengeId)
            ?? throw new NotFoundException("Challenge not found.");
        if (!challenge.IsActive || challenge.EndDate < DateTime.UtcNow)
            throw new BusinessRuleException("This challenge is no longer open.");
        return challenge;
    }

    private static void Apply(WeeklyChallenge c, CreateWeeklyChallengeDto dto)
    {
        c.Title = dto.Title;
        c.Description = dto.Description;
        c.StartDate = dto.StartDate;
        c.EndDate = dto.EndDate;
        c.TargetExerciseCount = dto.TargetExerciseCount;
        c.TargetPoints = dto.TargetPoints;
        c.TargetAccuracy = dto.TargetAccuracy;
        c.BonusPoints = dto.BonusPoints;
        c.MaxParticipants = dto.MaxParticipants;
        c.IsTeamChallenge = dto.IsTeamChallenge;
        c.ImageUrl = dto.ImageUrl;
    }
}
