using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Models.DTOs.Admin;
using NeuroPath.Core.Models.DTOs.Social;
using NeuroPath.Core.Services;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

/// <summary>Reports: creating one from the app, and the admin reports screen (list, counts, review + notification).</summary>
public class ReportServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    private ReportService Service() => new(_database.Context);

    private static CreateReportDto Body(string type, int id, ReportReason reason = ReportReason.Inappropriate) => new()
    {
        ReportedEntityType = type,
        ReportedEntityId = id,
        Reason = reason,
        Description = "  Rude team name.  "
    };

    private async Task<int> AddTeamAsync(string name, string leaderId)
        => (await new TeamService(_database.Context).CreateAsync(new CreateTeamDto { Name = name, MaxMembers = 10 }, leaderId)).Id;

    [Fact]
    public async Task Create_TrimsDescription_AndRejectsASecondPendingReportOfTheSameItem()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddUserAsync(_database.Context, "leader");
        var teamId = await AddTeamAsync("Night Owls", "leader");

        var report = await Service().CreateAsync(Body("team", teamId), "player");

        Assert.Equal("Team", report.ReportedEntityType);
        Assert.Equal("Rude team name.", report.Description);
        Assert.Equal(ReportStatus.Pending, report.Status);
        await Assert.ThrowsAsync<ConflictException>(() => Service().CreateAsync(Body("Team", teamId), "player"));
    }

    [Fact]
    public async Task GetAll_FiltersByStatus_AndFillsTargetNames()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddUserAsync(_database.Context, "leader");
        await TestData.AddUserAsync(_database.Context, "admin");
        var teamId = await AddTeamAsync("Night Owls", "leader");
        var exercise = await TestData.AddExerciseAsync(_database.Context);
        var teamReport = await Service().CreateAsync(Body("Team", teamId), "player");
        await Service().CreateAsync(Body("Exercise", exercise.Id, ReportReason.Bug), "player");
        await Service().ReviewAsync(teamReport.Id, new ReviewReportDto { Status = ReportStatus.Dismissed }, "admin");

        var pending = await Service().GetAllAsync(status: ReportStatus.Pending);
        var all = await Service().GetAllAsync();

        var onlyPending = Assert.Single(pending);
        Assert.Equal(exercise.Title, onlyPending.TargetName);
        Assert.Equal(2, all.Count);
        Assert.Equal(ReportStatus.Pending, all[0].Status);
        var dismissed = all[1];
        Assert.Equal("Night Owls", dismissed.TargetName);
        Assert.Equal("admin", dismissed.ReviewedByUserName);
    }

    [Fact]
    public async Task Counts_GroupReportsByStatus()
    {
        await TestData.AddUserAsync(_database.Context, "a");
        await TestData.AddUserAsync(_database.Context, "b");
        await TestData.AddUserAsync(_database.Context, "admin");
        var exercise = await TestData.AddExerciseAsync(_database.Context);
        var first = await Service().CreateAsync(Body("Exercise", exercise.Id, ReportReason.Bug), "a");
        await Service().CreateAsync(Body("Exercise", exercise.Id, ReportReason.Bug), "b");
        await Service().ReviewAsync(first.Id, new ReviewReportDto { Status = ReportStatus.Resolved }, "admin");

        var counts = await Service().GetCountsAsync();

        Assert.Equal(1, counts.Pending);
        Assert.Equal(0, counts.Reviewed);
        Assert.Equal(1, counts.Resolved);
        Assert.Equal(0, counts.Dismissed);
    }

    [Fact]
    public async Task Review_NotifiesReporterOnlyWhenFirstClosed_AndKeepsNotesInternal()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddUserAsync(_database.Context, "leader");
        await TestData.AddUserAsync(_database.Context, "admin");
        var teamId = await AddTeamAsync("Night Owls", "leader");
        var report = await Service().CreateAsync(Body("Team", teamId), "player");

        await Service().ReviewAsync(report.Id, new ReviewReportDto { Status = ReportStatus.Reviewed, ReviewNotes = "Asked the leader." }, "admin");
        await using (var check = _database.NewContext())
            Assert.False(await check.Notifications.AnyAsync());

        var ok = await Service().ReviewAsync(report.Id, new ReviewReportDto { Status = ReportStatus.Resolved, ReviewNotes = "Renamed." }, "admin");
        await Service().ReviewAsync(report.Id, new ReviewReportDto { Status = ReportStatus.Dismissed }, "admin");
        var missing = await Service().ReviewAsync(9999, new ReviewReportDto { Status = ReportStatus.Resolved }, "admin");

        await using var after = _database.NewContext();
        Assert.True(ok);
        Assert.False(missing);
        var notification = await after.Notifications.SingleAsync();
        Assert.Equal("player", notification.UserId);
        Assert.Equal(NotificationType.SupportReply, notification.Type);
        Assert.Equal("Report", notification.ReferenceType);
        Assert.Equal(report.Id, notification.ReferenceId);
        Assert.Contains("Night Owls", notification.Message);
        Assert.Contains("took action", notification.Message);
        Assert.DoesNotContain("Renamed", notification.Message);
        var saved = await after.Reports.SingleAsync();
        Assert.Equal(ReportStatus.Dismissed, saved.Status);
        Assert.Equal("admin", saved.ReviewedByUserId);
    }
}
