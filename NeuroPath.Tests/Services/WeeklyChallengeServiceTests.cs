using NeuroPath.Core.Enums;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Models.Domain.Challenges;
using NeuroPath.Core.Models.Domain.Identity;
using NeuroPath.Core.Models.DTOs.Admin;
using NeuroPath.Core.Services;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

/// <summary>Weekly challenges: joining, "my challenges", the per-challenge board and the admin list.</summary>
public class WeeklyChallengeServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    private WeeklyChallengeService Service() => new(_database.Context);

    private async Task<WeeklyChallenge> AddChallengeAsync(string title, DateTime start, DateTime end, bool isTeam = false, decimal? accuracy = null)
    {
        var challenge = new WeeklyChallenge
        {
            Title = title, Description = title, StartDate = start, EndDate = end,
            TargetExerciseCount = 10, TargetPoints = 500, TargetAccuracy = accuracy, BonusPoints = 150, IsTeamChallenge = isTeam
        };
        _database.Context.WeeklyChallenges.Add(challenge);
        await _database.Context.SaveChangesAsync();
        return challenge;
    }

    [Fact]
    public async Task GetMine_ReturnsOnlyTheUsersChallenges_NewestFirst_WithProgress()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddUserAsync(_database.Context, "other");
        var now = DateTime.UtcNow;
        var past = await AddChallengeAsync("Last week", now.AddDays(-10), now.AddDays(-3));
        var current = await AddChallengeAsync("This week", now.AddDays(-2), now.AddDays(4), accuracy: 80m);
        var notJoined = await AddChallengeAsync("Someone else's", now.AddDays(-2), now.AddDays(4));
        _database.Context.UserChallenges.AddRange(
            new UserChallenge { UserId = "player", WeeklyChallengeId = past.Id, Status = ChallengeStatus.Completed, EarnedPoints = 640, CompletedExercises = 11, CompletedAt = now.AddDays(-4) },
            new UserChallenge { UserId = "player", WeeklyChallengeId = current.Id, Status = ChallengeStatus.InProgress, EarnedPoints = 120, CompletedExercises = 2, CurrentAccuracy = 87.456m },
            new UserChallenge { UserId = "other", WeeklyChallengeId = notJoined.Id });
        await _database.Context.SaveChangesAsync();

        var mine = await Service().GetMineAsync("player");

        Assert.Equal(new[] { "This week", "Last week" }, mine.Select(m => m.Challenge.Title));
        var running = mine[0];
        Assert.Equal("InProgress", running.Status);
        Assert.Equal(120, running.EarnedPoints);
        Assert.Equal(2, running.CompletedExercises);
        Assert.Equal(87.5m, running.CurrentAccuracy);
        Assert.Equal(80m, running.Challenge.TargetAccuracy);
        Assert.Equal(1, running.Challenge.ParticipantCount);
        Assert.Equal("Completed", mine[1].Status);
        Assert.NotNull(mine[1].CompletedAt);
    }

    [Fact]
    public async Task GetMine_WithoutJoinedChallenges_IsEmpty()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await AddChallengeAsync("This week", DateTime.UtcNow.AddDays(-1), DateTime.UtcNow.AddDays(5));

        Assert.Empty(await Service().GetMineAsync("player"));
    }

    [Fact]
    public async Task Join_ThenJoinAgain_ReturnsFalse_AndTeamChallengeIsRejected()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        var now = DateTime.UtcNow;
        var solo = await AddChallengeAsync("Solo", now.AddDays(-1), now.AddDays(5));
        var team = await AddChallengeAsync("Team", now.AddDays(-1), now.AddDays(5), isTeam: true);

        Assert.True(await Service().JoinAsync(solo.Id, "player"));
        Assert.False(await Service().JoinAsync(solo.Id, "player"));
        await Assert.ThrowsAsync<BusinessRuleException>(() => Service().JoinAsync(team.Id, "player"));
        Assert.Single(await Service().GetMineAsync("player"));
    }

    [Fact]
    public async Task Leaderboard_HidesPlayersWhoOptedOutOfLeaderboards()
    {
        await TestData.AddUserAsync(_database.Context, "visible");
        await TestData.AddUserAsync(_database.Context, "hidden");
        _database.Context.Set<UserSettings>().Add(new UserSettings { UserId = "hidden", ShowOnLeaderboard = false });
        var now = DateTime.UtcNow;
        var challenge = await AddChallengeAsync("This week", now.AddDays(-1), now.AddDays(5));
        _database.Context.UserChallenges.AddRange(
            new UserChallenge { UserId = "visible", WeeklyChallengeId = challenge.Id, EarnedPoints = 100 },
            new UserChallenge { UserId = "hidden", WeeklyChallengeId = challenge.Id, EarnedPoints = 300 });
        await _database.Context.SaveChangesAsync();

        var board = await Service().GetLeaderboardAsync(challenge.Id);

        var row = Assert.Single(board);
        Assert.Equal("visible", row.UserName);
        Assert.Equal(1, row.Rank);
    }

    [Fact]
    public async Task AdminList_FiltersByState_AndCountsCompletions()
    {
        await TestData.AddUserAsync(_database.Context, "a");
        await TestData.AddUserAsync(_database.Context, "b");
        var now = DateTime.UtcNow;
        var upcoming = await AddChallengeAsync("Next week", now.AddDays(3), now.AddDays(9));
        var running = await AddChallengeAsync("This week", now.AddDays(-2), now.AddDays(4));
        var ended = await AddChallengeAsync("Last week", now.AddDays(-10), now.AddDays(-3));
        var off = await AddChallengeAsync("Switched off", now.AddDays(-1), now.AddDays(5));
        off.IsActive = false;
        _database.Context.UserChallenges.AddRange(
            new UserChallenge { UserId = "a", WeeklyChallengeId = running.Id, Status = ChallengeStatus.Completed, CompletedAt = now },
            new UserChallenge { UserId = "b", WeeklyChallengeId = running.Id, Status = ChallengeStatus.InProgress });
        await _database.Context.SaveChangesAsync();
        var service = Service();

        var current = await service.GetAdminListAsync(ChallengeListFilter.Current);
        Assert.Equal(new[] { "This week", "Next week" }, current.Select(c => c.Title));
        Assert.Equal(2, current[0].ParticipantCount);
        Assert.Equal(1, current[0].CompletedCount);

        Assert.Equal(new[] { "Last week" }, (await service.GetAdminListAsync(ChallengeListFilter.Ended)).Select(c => c.Title));
        var inactive = Assert.Single(await service.GetAdminListAsync(ChallengeListFilter.Inactive));
        Assert.False(inactive.IsActive);

        var all = await service.GetAdminListAsync(ChallengeListFilter.All);
        Assert.Equal(new[] { upcoming.Id, off.Id, running.Id, ended.Id }, all.Select(c => c.Id));
        Assert.Single(await service.GetAdminListAsync(ChallengeListFilter.All, page: 2, pageSize: 3));
    }

    [Fact]
    public async Task CreateAndUpdate_SaveTheParticipantLimit()
    {
        var start = DateTime.UtcNow.AddDays(1);
        var dto = new CreateWeeklyChallengeDto
        {
            Title = "Capped", Description = "Only a few places", StartDate = start, EndDate = start.AddDays(7),
            TargetExerciseCount = 5, BonusPoints = 100, MaxParticipants = 25
        };

        var created = await Service().CreateAsync(dto);
        Assert.Equal(25, created.MaxParticipants);
        Assert.True(created.IsActive);

        dto.MaxParticipants = null;
        var updated = await Service().UpdateAsync(created.Id, dto);
        Assert.NotNull(updated);
        Assert.Null(updated.MaxParticipants);
    }
}
