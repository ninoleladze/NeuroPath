using System.Net;
using System.Net.Http.Json;
using NeuroPath.Core.Models.Domain.Identity;
using NeuroPath.Core.Models.Domain.Quizzes;
using NeuroPath.Core.Models.Domain.Training;
using NeuroPath.Core.Models.DTOs.Gamification;
using NeuroPath.Core.Services;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

public class GameLeaderboardTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    private LeaderboardService CreateService() => new(_database.Context, _database.Cache);

    private async Task LogAsync(string userId, int exerciseId, int score, decimal accuracy = 90, int daysAgo = 0)
    {
        _database.Context.UserExerciseLogs.Add(new UserExerciseLog
        {
            UserId = userId, ExerciseId = exerciseId, Score = score, AccuracyPercent = accuracy,
            DurationSeconds = 60, CompletedAt = DateTime.UtcNow.AddDays(-daysAgo),
        });
        await _database.Context.SaveChangesAsync();
    }

    private async Task AttemptAsync(string userId, int quizId, decimal percent, int seconds)
    {
        var done = DateTime.UtcNow;
        _database.Context.UserQuizAttempts.Add(new UserQuizAttempt
        {
            UserId = userId, QuizId = quizId, ScorePercent = percent, StartedAt = done.AddSeconds(-seconds), CompletedAt = done,
        });
        await _database.Context.SaveChangesAsync();
    }

    [Fact]
    public async Task GameBoard_RanksEachPlayersBestScore()
    {
        foreach (var id in new[] { "ana", "beka", "dato" }) await TestData.AddUserAsync(_database.Context, id);
        var game = await TestData.AddExerciseAsync(_database.Context);
        await LogAsync("ana", game.Id, 40);
        await LogAsync("ana", game.Id, 75);
        await LogAsync("beka", game.Id, 60);
        await LogAsync("dato", game.Id, 75, accuracy: 70);

        var board = await CreateService().GetGameBoardAsync(game.Id, "alltime", "beka");

        Assert.NotNull(board);
        Assert.Equal(3, board.Players);
        Assert.Equal(["ana", "dato", "beka"], board.Entries.Select(e => e.UserId));
        Assert.Equal(75, board.Entries[0].Score);
        Assert.Equal(2, board.Entries[0].Plays);
        Assert.Equal(3, board.Me!.Rank);
    }

    [Fact]
    public async Task GameBoard_WeeklyIgnoresOlderRuns()
    {
        await TestData.AddUserAsync(_database.Context, "ana");
        await TestData.AddUserAsync(_database.Context, "beka");
        var game = await TestData.AddExerciseAsync(_database.Context);
        await LogAsync("ana", game.Id, 999, daysAgo: 20);
        await LogAsync("beka", game.Id, 10);

        var board = await CreateService().GetGameBoardAsync(game.Id, "weekly");

        Assert.Equal(["beka"], board!.Entries.Select(e => e.UserId));
    }

    [Fact]
    public async Task GameBoard_HidesPlayersWhoOptedOut()
    {
        await TestData.AddUserAsync(_database.Context, "ana");
        await TestData.AddUserAsync(_database.Context, "hidden");
        _database.Context.UserSettings.Add(new UserSettings { UserId = "hidden", ShowOnLeaderboard = false });
        await _database.Context.SaveChangesAsync();
        var game = await TestData.AddExerciseAsync(_database.Context);
        await LogAsync("ana", game.Id, 10);
        await LogAsync("hidden", game.Id, 500);

        var board = await CreateService().GetGameBoardAsync(game.Id, "alltime");

        Assert.Equal(["ana"], board!.Entries.Select(e => e.UserId));
    }

    [Fact]
    public async Task QuizBoard_HigherPercentWins_ThenTheFasterAttempt()
    {
        foreach (var id in new[] { "author", "ana", "beka", "dato" }) await TestData.AddUserAsync(_database.Context, id);
        var quiz = await TestData.AddPublishedQuizAsync(_database.Context, "author");
        await AttemptAsync("ana", quiz.Id, 80, 100);
        await AttemptAsync("beka", quiz.Id, 100, 300);
        await AttemptAsync("dato", quiz.Id, 100, 120);

        var board = await CreateService().GetQuizBoardAsync(quiz.Id, "alltime");

        Assert.Equal(["dato", "beka", "ana"], board!.Entries.Select(e => e.UserId));
        Assert.Equal(120, board.Entries[0].Seconds);
    }

    [Fact]
    public async Task Champions_ListEveryGame_WithItsLeaderAndMyRank()
    {
        await TestData.AddUserAsync(_database.Context, "ana");
        await TestData.AddUserAsync(_database.Context, "beka");
        var played = await TestData.AddExerciseAsync(_database.Context);
        var untouched = await TestData.AddExerciseAsync(_database.Context);
        await LogAsync("ana", played.Id, 90);
        await LogAsync("beka", played.Id, 50);

        var champions = await CreateService().GetChampionsAsync("alltime", "beka");

        var top = champions.Games.Single(g => g.Id == played.Id);
        Assert.Equal("ana", top.Champion!.UserId);
        Assert.Equal(2, top.Players);
        Assert.Equal(2, top.MyRank);
        var empty = champions.Games.Single(g => g.Id == untouched.Id);
        Assert.Null(empty.Champion);
        Assert.Null(empty.MyRank);
    }

    [Fact]
    public async Task StreakBoard_CountsOnlyStreaksStillAlive()
    {
        await TestData.AddUserAsync(_database.Context, "ana");
        await TestData.AddUserAsync(_database.Context, "beka");
        await TestData.AddStreakAsync(_database.Context, "ana", current: 5, lastActivity: DateTime.UtcNow);
        var lapsed = await TestData.AddStreakAsync(_database.Context, "beka", current: 30, lastActivity: DateTime.UtcNow.AddDays(-5));
        lapsed.LongestStreak = 30;
        await _database.Context.SaveChangesAsync();

        var board = await CreateService().GetStreakBoardAsync();

        Assert.Equal(["ana"], board.Current.Select(e => e.UserId));
        Assert.Equal("beka", board.Longest[0].UserId);
        Assert.Equal(30, board.Longest[0].Days);
    }

    [Fact]
    public async Task UnknownGame_ReturnsNull()
    {
        Assert.Null(await CreateService().GetGameBoardAsync(12345, "alltime"));
    }
}

public class GameLeaderboardEndpointTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Boards_ArePublic()
    {
        var client = factory.CreateClient();

        Assert.NotNull(await client.GetFromJsonAsync<ChampionsDto>("/api/leaderboard/champions"));
        Assert.NotNull(await client.GetFromJsonAsync<StreakBoardDto>("/api/leaderboard/streaks"));
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/leaderboard/games/987654")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/leaderboard/champions?period=yearly")).StatusCode);
    }
}

public class BrainLevelsTests
{
    [Theory]
    [InlineData(0, 1)]
    [InlineData(99, 1)]
    [InlineData(100, 2)]
    [InlineData(221, 2)]
    [InlineData(250, 3)]
    [InlineData(450, 4)]
    public void LevelFor_FollowsTheCurve(int xp, int level) => Assert.Equal(level, NeuroPath.Core.Common.BrainLevels.LevelFor(xp));

    [Fact]
    public void StartOf_MatchesLevelFor()
    {
        for (var level = 1; level < 30; level++)
        {
            var start = NeuroPath.Core.Common.BrainLevels.StartOf(level);
            Assert.Equal(level, NeuroPath.Core.Common.BrainLevels.LevelFor(start));
            Assert.Equal(level - 1 == 0 ? 1 : level - 1, NeuroPath.Core.Common.BrainLevels.LevelFor(Math.Max(0, start - 1)));
        }
    }
}
