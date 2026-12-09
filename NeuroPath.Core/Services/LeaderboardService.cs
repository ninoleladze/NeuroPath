using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Common;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Interfaces;
using NeuroPath.Core.Models.Domain.Gamification;
using NeuroPath.Core.Models.DTOs.Gamification;

namespace NeuroPath.Core.Services;

public class LeaderboardService : ILeaderboardService
{
    private const int Size = 100;
    private static readonly string[] Periods = { "weekly", "monthly", "alltime" };

    private readonly INeuroPathDbContext _db;
    private readonly ICacheService _cache;

    public LeaderboardService(INeuroPathDbContext db, ICacheService cache)
    {
        _db = db;
        _cache = cache;
    }

    public async Task<List<LeaderboardEntryDto>> GetLeaderboardAsync(string period = "weekly")
    {
        var normalized = Normalize(period);
        var key = $"leaderboard-{normalized}";
        if (_cache.TryGet<List<LeaderboardEntryDto>>(key, out var cached) && cached != null) return cached;

        var list = await ComputeAsync(normalized);
        _cache.Set(key, list, TimeSpan.FromMinutes(5));
        return list;
    }

    public async Task RefreshLeaderboardAsync(string period)
    {
        var normalized = Normalize(period);
        var entries = await ComputeAsync(normalized);

        await using var transaction = await _db.Database.BeginTransactionAsync();
        await _db.LeaderboardEntries.Where(e => e.Period == normalized).ExecuteDeleteAsync();
        _db.LeaderboardEntries.AddRange(entries.Select(e => new LeaderboardEntry
        {
            UserId = e.UserId,
            Period = normalized,
            TotalPoints = e.TotalPoints,
            Rank = e.Rank,
            ExercisesCompleted = e.ExercisesCompleted,
            QuizzesCompleted = e.QuizzesCompleted
        }));
        await _db.SaveChangesAsync();
        await transaction.CommitAsync();

        _cache.Remove($"leaderboard-{normalized}");
    }

    private async Task<List<LeaderboardEntryDto>> ComputeAsync(string period)
    {
        var cutoff = period switch
        {
            "weekly" => DateTime.UtcNow.AddDays(-7),
            "monthly" => DateTime.UtcNow.AddDays(-30),
            _ => DateTime.MinValue
        };

        var visibleUsers = _db.Users.Where(u => u.IsActive && !u.IsBlocked && (u.UserSettings == null || u.UserSettings.ShowOnLeaderboard));

        var rows = period == "alltime"
            ? await visibleUsers
                .Where(u => u.TotalPoints > 0)
                .OrderByDescending(u => u.TotalPoints).ThenBy(u => u.UserName)
                .Take(Size)
                .Select(u => new
                {
                    u.Id,
                    u.UserName,
                    u.AvatarUrl,
                    Points = u.TotalPoints,
                    Exercises = u.ExerciseLogs.Count(),
                    Quizzes = u.QuizAttempts.Count(a => a.CompletedAt != null)
                })
                .ToListAsync()
            : await visibleUsers
                .Select(u => new
                {
                    u.Id,
                    u.UserName,
                    u.AvatarUrl,
                    Points = _db.PointTransactions.Where(t => t.UserId == u.Id && t.CreatedAt >= cutoff).Sum(t => (int?)t.Amount) ?? 0,
                    Exercises = u.ExerciseLogs.Count(l => l.CompletedAt >= cutoff),
                    Quizzes = u.QuizAttempts.Count(a => a.CompletedAt >= cutoff)
                })
                .Where(x => x.Points > 0)
                .OrderByDescending(x => x.Points).ThenBy(x => x.UserName)
                .Take(Size)
                .ToListAsync();

        return rows.Select((r, i) => new LeaderboardEntryDto
        {
            Rank = i + 1,
            UserId = r.Id,
            UserName = r.UserName ?? string.Empty,
            AvatarUrl = r.AvatarUrl,
            TotalPoints = r.Points,
            ExercisesCompleted = r.Exercises,
            QuizzesCompleted = r.Quizzes
        }).ToList();
    }

    private static string Normalize(string period)
    {
        var value = (period ?? string.Empty).Trim().ToLowerInvariant();
        if (!Periods.Contains(value))
            throw new BusinessRuleException("Period must be one of: weekly, monthly, alltime.");
        return value;
    }

    // ---------------- Per-game / per-quiz boards ----------------

    private const int BoardSize = 50;
    private static readonly TimeSpan BoardCacheTime = TimeSpan.FromSeconds(30);

    private sealed record GameRow(int ExerciseId, string UserId, string? UserName, string? AvatarUrl, int Score, decimal Accuracy, DateTime At);
    private sealed record QuizRow(int QuizId, string UserId, string? UserName, string? AvatarUrl, decimal Percent, int Seconds, DateTime At);
    private sealed record Rankings(Dictionary<int, List<BoardEntryDto>> Games, Dictionary<int, List<BoardEntryDto>> Quizzes);

    private IQueryable<Models.Domain.Identity.User> VisibleUsers
        => _db.Users.Where(u => u.IsActive && !u.IsBlocked && (u.UserSettings == null || u.UserSettings.ShowOnLeaderboard));

    private static DateTime Cutoff(string period) => period switch
    {
        "weekly" => DateTime.UtcNow.AddDays(-7),
        "monthly" => DateTime.UtcNow.AddDays(-30),
        _ => DateTime.MinValue
    };

    public async Task<ChampionsDto> GetChampionsAsync(string period, string? userId = null)
    {
        var normalized = Normalize(period);
        var rankings = await GetRankingsAsync(normalized);

        var games = await _db.Exercises.AsNoTracking().Where(e => e.IsActive)
            .OrderBy(e => e.Title).Select(e => new { e.Id, e.Title }).ToListAsync();
        var quizzes = await _db.Quizzes.AsNoTracking().Where(q => q.IsActive && q.IsPublished)
            .OrderBy(q => q.Title).Select(q => new { q.Id, q.Title }).ToListAsync();

        ChampionDto Champion(int id, string title, string kind, Dictionary<int, List<BoardEntryDto>> source)
        {
            var list = source.GetValueOrDefault(id) ?? [];
            return new ChampionDto
            {
                Id = id,
                Title = title,
                Kind = kind,
                Players = list.Count,
                Champion = list.FirstOrDefault(),
                MyRank = userId == null ? null : list.FirstOrDefault(e => e.UserId == userId)?.Rank,
            };
        }

        return new ChampionsDto
        {
            Games = games.Select(g => Champion(g.Id, g.Title, BoardKinds.Game, rankings.Games)).ToList(),
            Quizzes = quizzes.Select(q => Champion(q.Id, q.Title, BoardKinds.Quiz, rankings.Quizzes)).ToList(),
        };
    }

    public async Task<BoardDto?> GetGameBoardAsync(int exerciseId, string period, string? userId = null)
    {
        var normalized = Normalize(period);
        var title = await _db.Exercises.AsNoTracking().Where(e => e.Id == exerciseId && e.IsActive).Select(e => e.Title).FirstOrDefaultAsync();
        if (title == null) return null;

        var list = (await GetRankingsAsync(normalized)).Games.GetValueOrDefault(exerciseId) ?? [];
        return ToBoard(exerciseId, title, BoardKinds.Game, list, userId);
    }

    public async Task<BoardDto?> GetQuizBoardAsync(int quizId, string period, string? userId = null)
    {
        var normalized = Normalize(period);
        var title = await _db.Quizzes.AsNoTracking().Where(q => q.Id == quizId && q.IsActive && q.IsPublished).Select(q => q.Title).FirstOrDefaultAsync();
        if (title == null) return null;

        var list = (await GetRankingsAsync(normalized)).Quizzes.GetValueOrDefault(quizId) ?? [];
        return ToBoard(quizId, title, BoardKinds.Quiz, list, userId);
    }

    public async Task<StreakBoardDto> GetStreakBoardAsync()
    {
        if (_cache.TryGet<StreakBoardDto>("leaderboard-streaks", out var cached) && cached != null) return cached;

        var now = DateTime.UtcNow;
        var rows = await _db.Streaks.AsNoTracking()
            .Join(VisibleUsers, s => s.UserId, u => u.Id, (s, u) => new
            {
                Streak = s,
                u.UserName,
                u.AvatarUrl,
                TimeZoneId = u.UserSettings != null ? u.UserSettings.TimeZoneId : null
            })
            .ToListAsync();

        static List<StreakEntryDto> Top(IEnumerable<(string UserId, string? UserName, string? AvatarUrl, int Days)> source)
            => source.Where(x => x.Days > 0)
                .OrderByDescending(x => x.Days).ThenBy(x => x.UserName)
                .Take(20)
                .Select((x, i) => new StreakEntryDto { Rank = i + 1, UserId = x.UserId, UserName = x.UserName ?? string.Empty, AvatarUrl = x.AvatarUrl, Days = x.Days })
                .ToList();

        var board = new StreakBoardDto
        {
            Current = Top(rows.Select(r => (r.Streak.UserId, r.UserName, r.AvatarUrl, UserTime.EffectiveStreak(r.Streak, now, UserTime.Resolve(r.TimeZoneId))))),
            Longest = Top(rows.Select(r => (r.Streak.UserId, r.UserName, r.AvatarUrl, r.Streak.LongestStreak))),
        };
        _cache.Set("leaderboard-streaks", board, BoardCacheTime);
        return board;
    }

    private static BoardDto ToBoard(int id, string title, string kind, List<BoardEntryDto> list, string? userId) => new()
    {
        Id = id,
        Title = title,
        Kind = kind,
        Players = list.Count,
        Entries = list.Take(BoardSize).ToList(),
        Me = userId == null ? null : list.FirstOrDefault(e => e.UserId == userId),
    };

    /// <summary>Every player's best result on every game and quiz in the period, ranked. Cached briefly.</summary>
    private async Task<Rankings> GetRankingsAsync(string period)
    {
        var key = $"leaderboard-boards-{period}";
        if (_cache.TryGet<Rankings>(key, out var cached) && cached != null) return cached;

        var cutoff = Cutoff(period);

        var gameRows = await _db.UserExerciseLogs.AsNoTracking()
            .Where(l => l.CompletedAt >= cutoff)
            .Join(VisibleUsers, l => l.UserId, u => u.Id, (l, u) => new GameRow(l.ExerciseId, l.UserId, u.UserName, u.AvatarUrl, l.Score, l.AccuracyPercent, l.CompletedAt))
            .ToListAsync();

        var quizRows = (await _db.UserQuizAttempts.AsNoTracking()
            .Where(a => a.CompletedAt != null && a.CompletedAt >= cutoff)
            .Join(VisibleUsers, a => a.UserId, u => u.Id, (a, u) => new { a.QuizId, a.UserId, u.UserName, u.AvatarUrl, a.ScorePercent, a.StartedAt, CompletedAt = a.CompletedAt!.Value })
            .ToListAsync())
            .Select(a => new QuizRow(a.QuizId, a.UserId, a.UserName, a.AvatarUrl, a.ScorePercent, (int)Math.Max(0, (a.CompletedAt - a.StartedAt).TotalSeconds), a.CompletedAt))
            .ToList();

        var rankings = new Rankings(
            gameRows.GroupBy(r => r.ExerciseId).ToDictionary(g => g.Key, g => RankGame(g)),
            quizRows.GroupBy(r => r.QuizId).ToDictionary(g => g.Key, g => RankQuiz(g)));

        _cache.Set(key, rankings, BoardCacheTime);
        return rankings;
    }

    /// <summary>Best run per player: highest score, then accuracy, then whoever got there first.</summary>
    private static List<BoardEntryDto> RankGame(IEnumerable<GameRow> rows)
        => rows.GroupBy(r => r.UserId)
            .Select(g =>
            {
                var best = g.OrderByDescending(r => r.Score).ThenByDescending(r => r.Accuracy).ThenBy(r => r.At).First();
                return new BoardEntryDto
                {
                    UserId = best.UserId, UserName = best.UserName ?? string.Empty, AvatarUrl = best.AvatarUrl,
                    Score = best.Score, Accuracy = best.Accuracy, Plays = g.Count(), AchievedAt = best.At,
                };
            })
            .OrderByDescending(e => e.Score).ThenByDescending(e => e.Accuracy).ThenBy(e => e.AchievedAt).ThenBy(e => e.UserName)
            .Select((e, i) => { e.Rank = i + 1; return e; })
            .ToList();

    /// <summary>Best attempt per player: highest percent, then fastest, then whoever got there first.</summary>
    private static List<BoardEntryDto> RankQuiz(IEnumerable<QuizRow> rows)
        => rows.GroupBy(r => r.UserId)
            .Select(g =>
            {
                var best = g.OrderByDescending(r => r.Percent).ThenBy(r => r.Seconds).ThenBy(r => r.At).First();
                return new BoardEntryDto
                {
                    UserId = best.UserId, UserName = best.UserName ?? string.Empty, AvatarUrl = best.AvatarUrl,
                    Score = best.Percent, Seconds = best.Seconds, Plays = g.Count(), AchievedAt = best.At,
                };
            })
            .OrderByDescending(e => e.Score).ThenBy(e => e.Seconds).ThenBy(e => e.AchievedAt).ThenBy(e => e.UserName)
            .Select((e, i) => { e.Rank = i + 1; return e; })
            .ToList();
}
