using NeuroPath.Core.Enums;
using NeuroPath.Core.Models.DTOs.Social;
using NeuroPath.Core.Services;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

/// <summary>The team reads the Teams page relies on: "my teams", search and the caller's role.</summary>
public class TeamServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    private TeamService Service() => new(_database.Context);

    private static CreateTeamDto Body(string name, string? description = null) => new() { Name = name, Description = description, MaxMembers = 10 };

    [Fact]
    public async Task Create_ReturnsLeaderRole_AndGetMineListsOnlyActiveTeamsOfTheUser()
    {
        await TestData.AddUserAsync(_database.Context, "leader");
        await TestData.AddUserAsync(_database.Context, "other");

        var created = await Service().CreateAsync(Body("Night Owls"), "leader");
        var archived = await Service().CreateAsync(Body("Old Crew"), "leader");
        await Service().CreateAsync(Body("Someone Else"), "other");
        await Service().ArchiveAsync(archived.Id, "leader", isAdmin: false);

        Assert.Equal(TeamRole.Leader, created.MyRole);
        var mine = await Service().GetMineAsync("leader");
        var team = Assert.Single(mine);
        Assert.Equal("Night Owls", team.Name);
        Assert.Equal(TeamRole.Leader, team.MyRole);
        Assert.Equal(1, team.MemberCount);
    }

    [Fact]
    public async Task GetById_FillsMyRoleOnlyForMembers()
    {
        await TestData.AddUserAsync(_database.Context, "leader");
        await TestData.AddUserAsync(_database.Context, "member");
        await TestData.AddUserAsync(_database.Context, "visitor");
        var team = await Service().CreateAsync(Body("Focus Squad"), "leader");
        Assert.True(await Service().JoinAsync(team.Id, "member"));

        Assert.Equal(TeamRole.Leader, (await Service().GetByIdAsync(team.Id, "leader"))!.MyRole);
        Assert.Equal(TeamRole.Member, (await Service().GetByIdAsync(team.Id, "member"))!.MyRole);
        Assert.Null((await Service().GetByIdAsync(team.Id, "visitor"))!.MyRole);
        Assert.Null((await Service().GetByIdAsync(team.Id))!.MyRole);
        Assert.Equal(2, (await Service().GetByIdAsync(team.Id))!.MemberCount);
    }

    [Fact]
    public async Task GetAll_SearchMatchesNameOrDescription_IgnoringCase()
    {
        await TestData.AddUserAsync(_database.Context, "a");
        await TestData.AddUserAsync(_database.Context, "b");
        await TestData.AddUserAsync(_database.Context, "c");
        await Service().CreateAsync(Body("Memory Masters"), "a");
        await Service().CreateAsync(Body("Calm Minds", "We train memory every morning"), "b");
        await Service().CreateAsync(Body("Speed Readers"), "c");

        var found = await Service().GetAllAsync(search: "  MEMORY ", userId: "b");

        Assert.Equal(new[] { "Calm Minds", "Memory Masters" }, found.Select(t => t.Name).OrderBy(n => n));
        Assert.Equal(TeamRole.Leader, found.Single(t => t.Name == "Calm Minds").MyRole);
        Assert.Null(found.Single(t => t.Name == "Memory Masters").MyRole);
        Assert.Equal(3, (await Service().GetAllAsync(search: " ")).Count);
    }
}
