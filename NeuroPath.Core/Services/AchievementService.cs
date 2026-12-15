using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Interfaces;
using NeuroPath.Core.Models.Domain.Communication;
using NeuroPath.Core.Models.Domain.Gamification;
using NeuroPath.Core.Models.DTOs.Gamification;

namespace NeuroPath.Core.Services;

public class AchievementService : IAchievementService
{
    private const string CacheKey = "achievements";

    private readonly INeuroPathDbContext _db;
    private readonly ICacheService _cache;
    private readonly IProgressionService _progression;

    public AchievementService(INeuroPathDbContext db, ICacheService cache, IProgressionService progression)
    {
        _db = db;
        _cache = cache;
        _progression = progression;
    }

    public async Task<List<AchievementDto>> GetAllAsync(bool includeSecret = false)
    {
        if (!_cache.TryGet<List<AchievementDto>>(CacheKey, out var all) || all == null)
        {
            all = await _db.Achievements.AsNoTracking().Select(a => ToDto(a)).ToListAsync();
            _cache.Set(CacheKey, all, TimeSpan.FromMinutes(30));
        }
        return includeSecret ? all : all.Where(a => !a.IsSecret).ToList();
    }

    public async Task<List<UserAchievementDto>> GetUserAchievementsAsync(string userId)
        => await _db.UserAchievements.AsNoTracking()
            .Where(ua => ua.UserId == userId)
            .OrderByDescending(ua => ua.EarnedAt)
            .Select(ua => new UserAchievementDto
            {
                AchievementId = ua.AchievementId,
                AchievementName = ua.Achievement.Name,
                Tier = ua.Achievement.Tier,
                IconUrl = ua.Achievement.IconUrl,
                EarnedAt = ua.EarnedAt
            })
            .ToListAsync();

    public async Task<AchievementOverviewDto> GetProgressAsync(string userId)
    {
        var all = await GetAllAsync(includeSecret: true);
        var earned = await _db.UserAchievements.AsNoTracking()
            .Where(ua => ua.UserId == userId)
            .Select(ua => new { ua.AchievementId, ua.EarnedAt })
            .ToDictionaryAsync(ua => ua.AchievementId, ua => ua.EarnedAt);
        var stats = await GetStatsAsync(userId) ?? new UserStats(0, 0, 0, 0, 0);

        var visible = all
            .Where(a => !a.IsSecret || earned.ContainsKey(a.Id))
            .Select(a =>
            {
                var isEarned = earned.TryGetValue(a.Id, out var earnedAt);
                var requirements = Requirements(a.PointsRequired, a.ExercisesRequired, a.StreakDaysRequired, a.QuizzesRequired, a.CoursesRequired, stats);
                var progress = isEarned ? 1d
                    : requirements.Count == 0 ? 0d
                    : requirements.Average(r => Math.Min(1d, (double)r.Current / r.Required));
                return new AchievementProgressDto
                {
                    Id = a.Id,
                    Name = a.Name,
                    Description = a.Description,
                    IconUrl = a.IconUrl,
                    Tier = a.Tier,
                    BonusPoints = a.BonusPoints,
                    IsSecret = a.IsSecret,
                    IsEarned = isEarned,
                    EarnedAt = isEarned ? earnedAt : null,
                    Progress = Math.Round(progress, 4),
                    Requirements = requirements
                };
            })
            .OrderByDescending(a => a.IsEarned)
            .ThenByDescending(a => a.IsEarned ? a.EarnedAt : null)
            .ThenByDescending(a => a.Progress)
            .ThenBy(a => a.Name)
            .ToList();

        return new AchievementOverviewDto
        {
            EarnedCount = visible.Count(a => a.IsEarned),
            TotalCount = all.Count,
            BonusPointsEarned = visible.Where(a => a.IsEarned).Sum(a => a.BonusPoints),
            HiddenCount = all.Count - visible.Count,
            Achievements = visible
        };
    }

    public async Task<AchievementDto> CreateAsync(CreateAchievementDto dto)
    {
        var achievement = new Achievement();
        Apply(achievement, dto);
        _db.Achievements.Add(achievement);
        await _db.SaveChangesAsync();
        _cache.Remove(CacheKey);
        return ToDto(achievement);
    }

    public async Task<AchievementDto?> UpdateAsync(int id, CreateAchievementDto dto)
    {
        var achievement = await _db.Achievements.FindAsync(id);
        if (achievement == null) return null;
        Apply(achievement, dto);
        await _db.SaveChangesAsync();
        _cache.Remove(CacheKey);
        return ToDto(achievement);
    }

    public async Task<bool> DeleteAsync(int id)
    {
        var achievement = await _db.Achievements.FindAsync(id);
        if (achievement == null) return false;
        if (await _db.UserAchievements.AnyAsync(ua => ua.AchievementId == id))
            throw new ConflictException("This achievement has already been earned by users and cannot be deleted.");
        _db.Achievements.Remove(achievement);
        await _db.SaveChangesAsync();
        _cache.Remove(CacheKey);
        return true;
    }

    public async Task<List<UserAchievementDto>> CheckAndAwardAsync(string userId)
    {
        var earnedIds = await _db.UserAchievements.Where(ua => ua.UserId == userId).Select(ua => ua.AchievementId).ToListAsync();
        var candidates = await _db.Achievements.Where(a => !earnedIds.Contains(a.Id)).ToListAsync();
        if (candidates.Count == 0) return new List<UserAchievementDto>();

        var stats = await GetStatsAsync(userId);
        if (stats == null) return new List<UserAchievementDto>();

        var awarded = new List<UserAchievementDto>();
        var pending = new List<object>();
        await using var transaction = await _db.Database.BeginTransactionAsync();

        foreach (var achievement in candidates)
        {
            if (!Requirements(achievement.PointsRequired, achievement.ExercisesRequired, achievement.StreakDaysRequired,
                    achievement.QuizzesRequired, achievement.CoursesRequired, stats).All(r => r.IsMet))
                continue;

            var earnedAt = DateTime.UtcNow;
            var userAchievement = new UserAchievement { UserId = userId, AchievementId = achievement.Id, EarnedAt = earnedAt };
            var notification = new Notification
            {
                UserId = userId,
                Title = "Achievement unlocked",
                Message = $"You earned \"{achievement.Name}\" (+{achievement.BonusPoints} points).",
                Type = NotificationType.AchievementUnlocked,
                ReferenceId = achievement.Id,
                ReferenceType = nameof(Achievement)
            };
            _db.UserAchievements.Add(userAchievement);
            _db.Notifications.Add(notification);
            pending.Add(userAchievement);
            pending.Add(notification);
            await _progression.AwardPointsAsync(userId, achievement.BonusPoints, PointSource.Achievement, achievement.Id);

            awarded.Add(new UserAchievementDto
            {
                AchievementId = achievement.Id,
                AchievementName = achievement.Name,
                Tier = achievement.Tier,
                IconUrl = achievement.IconUrl,
                EarnedAt = earnedAt
            });
        }

        try
        {
            await _db.SaveChangesAsync();
            await transaction.CommitAsync();
        }
        catch (DbUpdateException)
        {
            await transaction.RollbackAsync();
            foreach (var entity in pending)
                _db.Entry(entity).State = EntityState.Detached;
            return new List<UserAchievementDto>();
        }
        return awarded;
    }

    private sealed record UserStats(int Points, int Streak, int Exercises, int Quizzes, int Courses);

    private Task<UserStats?> GetStatsAsync(string userId)
        => _db.Users
            .Where(u => u.Id == userId)
            .Select(u => new UserStats(
                u.TotalPoints,
                u.Streak != null ? u.Streak.CurrentStreak : 0,
                u.ExerciseLogs.Count(),
                u.QuizAttempts.Count(a => a.IsPassed),
                u.ModuleProgresses.Count(p => p.CompletedAt != null)))
            .FirstOrDefaultAsync();

    /// <summary>The conditions an achievement sets (only the ones it uses), with the user's current value for each.</summary>
    private static List<AchievementRequirementDto> Requirements(int? points, int? exercises, int? streak, int? quizzes, int? courses, UserStats stats)
    {
        var list = new List<AchievementRequirementDto>();
        void Add(string kind, int? required, int current)
        {
            if (required is > 0) list.Add(new AchievementRequirementDto { Kind = kind, Current = current, Required = required.Value });
        }
        Add("points", points, stats.Points);
        Add("exercises", exercises, stats.Exercises);
        Add("streak", streak, stats.Streak);
        Add("quizzes", quizzes, stats.Quizzes);
        Add("courses", courses, stats.Courses);
        return list;
    }

    private static void Apply(Achievement a, CreateAchievementDto dto)
    {
        a.Name = dto.Name;
        a.Description = dto.Description;
        a.IconUrl = dto.IconUrl;
        a.Tier = dto.Tier;
        a.BonusPoints = dto.BonusPoints;
        a.IsSecret = dto.IsSecret;
        a.PointsRequired = dto.PointsRequired;
        a.ExercisesRequired = dto.ExercisesRequired;
        a.StreakDaysRequired = dto.StreakDaysRequired;
        a.QuizzesRequired = dto.QuizzesRequired;
        a.CoursesRequired = dto.CoursesRequired;
    }

    private static AchievementDto ToDto(Achievement a) => new()
    {
        Id = a.Id,
        Name = a.Name,
        Description = a.Description,
        IconUrl = a.IconUrl,
        Tier = a.Tier,
        BonusPoints = a.BonusPoints,
        IsSecret = a.IsSecret,
        PointsRequired = a.PointsRequired,
        ExercisesRequired = a.ExercisesRequired,
        StreakDaysRequired = a.StreakDaysRequired,
        QuizzesRequired = a.QuizzesRequired,
        CoursesRequired = a.CoursesRequired
    };
}
