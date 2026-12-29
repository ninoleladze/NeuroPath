using NeuroPath.Core.Enums;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Models.Domain.Challenges;
using NeuroPath.Core.Models.Domain.Identity;
using NeuroPath.Core.Models.Domain.Social;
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

    private async Task<Team> AddTeamAsync(string name, params (string UserId, TeamRole Role)[] members)
    {
        var team = new Team { Name = name, CreatedByUserId = members[0].UserId };
        foreach (var (userId, role) in members) team.TeamMembers.Add(new TeamMember { UserId = userId, Role = role });
        _database.Context.Teams.Add(team);
        await _database.Context.SaveChangesAsync();
        return team;
    }

    [Fact]
    public async Task TeamStandings_RankByPoints_AndHideArchivedTeams()
    {
        await TestData.AddUserAsync(_database.Context, "a");
        await TestData.AddUserAsync(_database.Context, "b");
        await TestData.AddUserAsync(_database.Context, "c");
        var now = DateTime.UtcNow;
        var challenge = await AddChallengeAsync("Team Sprint", now.AddDays(-1), now.AddDays(5), isTeam: true);
        var owls = await AddTeamAsync("Night Owls", ("a", TeamRole.Leader), ("b", TeamRole.Member));
        var larks = await AddTeamAsync("Early Larks", ("b", TeamRole.Leader));
        var gone = await AddTeamAsync("Old Crew", ("c", TeamRole.Leader));
        gone.IsActive = false;
        _database.Context.TeamChallengeEntries.AddRange(
            new TeamChallengeEntry { TeamId = owls.Id, WeeklyChallengeId = challenge.Id, TotalPoints = 120, Status = ChallengeStatus.InProgress },
            new TeamChallengeEntry { TeamId = larks.Id, WeeklyChallengeId = challenge.Id, TotalPoints = 540, Status = ChallengeStatus.Completed, CompletedAt = now },
            new TeamChallengeEntry { TeamId = gone.Id, WeeklyChallengeId = challenge.Id, TotalPoints = 900 });
        await _database.Context.SaveChangesAsync();

        var standings = await Service().GetTeamStandingsAsync(challenge.Id);

        Assert.Equal(new[] { "Early Larks", "Night Owls" }, standings.Select(s => s.TeamName));
        Assert.Equal(new[] { 1, 2 }, standings.Select(s => s.Rank));
        Assert.Equal("Completed", standings[0].Status);
        Assert.Equal(2, standings[1].MemberCount);
        Assert.Equal(120, standings[1].TotalPoints);
    }

    [Fact]
    public async Task MyTeamEntries_ListEntriesOfTheUsersActiveTeams_WithTheirRole()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddUserAsync(_database.Context, "other");
        var now = DateTime.UtcNow;
        var challenge = await AddChallengeAsync("Team Sprint", now.AddDays(-1), now.AddDays(5), isTeam: true);
        var mineLed = await AddTeamAsync("Night Owls", ("player", TeamRole.Leader));
        var mineMember = await AddTeamAsync("Early Larks", ("other", TeamRole.Leader), ("player", TeamRole.Member));
        var notMine = await AddTeamAsync("Strangers", ("other", TeamRole.Leader));
        var archived = await AddTeamAsync("Old Crew", ("player", TeamRole.Leader));
        archived.IsActive = false;
        _database.Context.TeamChallengeEntries.AddRange(
            new TeamChallengeEntry { TeamId = mineLed.Id, WeeklyChallengeId = challenge.Id, TotalPoints = 40 },
            new TeamChallengeEntry { TeamId = mineMember.Id, WeeklyChallengeId = challenge.Id, TotalPoints = 75 },
            new TeamChallengeEntry { TeamId = notMine.Id, WeeklyChallengeId = challenge.Id },
            new TeamChallengeEntry { TeamId = archived.Id, WeeklyChallengeId = challenge.Id });
        await _database.Context.SaveChangesAsync();

        var entries = await Service().GetMyTeamEntriesAsync("player");

        Assert.Equal(new[] { "Early Larks", "Night Owls" }, entries.Select(e => e.TeamName));
        Assert.All(entries, e => { Assert.Equal(challenge.Id, e.ChallengeId); Assert.Equal("Team Sprint", e.ChallengeTitle); });
        Assert.Equal(TeamRole.Member, entries[0].MyRole);
        Assert.Equal(75, entries[0].TotalPoints);
        Assert.Equal(TeamRole.Leader, entries[1].MyRole);
        Assert.Equal("Joined", entries[1].Status);
    }

    [Fact]
    public async Task TeamEntries_ListOneTeamsChallenges_NewestFirst_WithPlaceAmongActiveTeams()
    {
        await TestData.AddUserAsync(_database.Context, "a");
        await TestData.AddUserAsync(_database.Context, "b");
        await TestData.AddUserAsync(_database.Context, "c");
        var now = DateTime.UtcNow;
        var past = await AddChallengeAsync("Last week", now.AddDays(-10), now.AddDays(-3), isTeam: true);
        var current = await AddChallengeAsync("This week", now.AddDays(-1), now.AddDays(5), isTeam: true);
        var owls = await AddTeamAsync("Night Owls", ("a", TeamRole.Leader));
        var larks = await AddTeamAsync("Early Larks", ("b", TeamRole.Leader));
        var gone = await AddTeamAsync("Old Crew", ("c", TeamRole.Leader));
        gone.IsActive = false;
        _database.Context.TeamChallengeEntries.AddRange(
            new TeamChallengeEntry { TeamId = owls.Id, WeeklyChallengeId = past.Id, TotalPoints = 700, Status = ChallengeStatus.Completed, CompletedAt = now.AddDays(-4) },
            new TeamChallengeEntry { TeamId = owls.Id, WeeklyChallengeId = current.Id, TotalPoints = 120, Status = ChallengeStatus.InProgress },
            new TeamChallengeEntry { TeamId = larks.Id, WeeklyChallengeId = current.Id, TotalPoints = 300, Status = ChallengeStatus.InProgress },
            new TeamChallengeEntry { TeamId = gone.Id, WeeklyChallengeId = current.Id, TotalPoints = 900 });
        await _database.Context.SaveChangesAsync();

        var entries = await Service().GetTeamEntriesAsync(owls.Id);

        Assert.Equal(new[] { "This week", "Last week" }, entries.Select(e => e.ChallengeTitle));
        Assert.Equal(120, entries[0].TotalPoints);
        Assert.Equal(500, entries[0].TargetPoints);
        Assert.Equal(150, entries[0].BonusPoints);
        Assert.Equal("InProgress", entries[0].Status);
        Assert.Equal(2, entries[0].Rank);
        Assert.Equal(2, entries[0].TeamCount);
        Assert.Equal("Completed", entries[1].Status);
        Assert.Equal(1, entries[1].Rank);
        Assert.Equal(1, entries[1].TeamCount);
        Assert.Empty(await Service().GetTeamEntriesAsync(9999));
    }
}
