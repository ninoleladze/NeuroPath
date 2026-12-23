using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Models.DTOs.Admin;
using NeuroPath.Core.Services;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

/// <summary>Admin side of support: ticket and feedback lists, counts, answers and the reply notifications.</summary>
public class SupportInboxServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    private SupportTicketService Tickets() => new(_database.Context);

    private FeedbackService Feedback() => new(_database.Context);

    private static CreateSupportTicketDto Ticket(string subject, TicketPriority priority = TicketPriority.Medium) => new()
    {
        Subject = subject,
        Description = "Something is not working.",
        Priority = priority
    };

    private static CreateFeedbackDto FeedbackEntry(string message) => new()
    {
        Subject = "General feedback",
        Message = message,
        Rating = 4,
        Category = "General"
    };

    [Fact]
    public async Task Resolve_SavesAnswer_AssignsResolver_AndNotifiesAuthor()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddUserAsync(_database.Context, "admin");
        var ticket = await Tickets().CreateAsync(Ticket("Can't log in"), "player");

        var resolved = await Tickets().ResolveAsync(ticket.Id, "Reset your password from the login page.", "admin");

        await using var check = _database.NewContext();
        var saved = await check.SupportTickets.SingleAsync();
        Assert.True(resolved);
        Assert.Equal(TicketStatus.Resolved, saved.Status);
        Assert.Equal("Reset your password from the login page.", saved.Resolution);
        Assert.Equal("admin", saved.AssignedToUserId);
        Assert.NotNull(saved.ResolvedAt);

        var notification = await check.Notifications.SingleAsync();
        Assert.Equal("player", notification.UserId);
        Assert.Equal(NotificationType.SupportReply, notification.Type);
        Assert.Equal("Your support request was answered", notification.Title);
        Assert.Contains("Can't log in", notification.Message);
        Assert.Contains("Reset your password", notification.Message);
        Assert.Equal(ticket.Id, notification.ReferenceId);
    }

    [Fact]
    public async Task Resolve_ClosedOrMissingTicket_ReturnsFalse_WithoutNotification()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        var ticket = await Tickets().CreateAsync(Ticket("Old issue"), "player");
        await _database.Context.SupportTickets.Where(t => t.Id == ticket.Id)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.Status, TicketStatus.Closed));

        Assert.False(await Tickets().ResolveAsync(ticket.Id, "Answer", "player"));
        Assert.False(await Tickets().ResolveAsync(ticket.Id + 100, "Answer", "player"));

        await using var check = _database.NewContext();
        Assert.Equal(0, await check.Notifications.CountAsync());
    }

    [Fact]
    public async Task Resolve_LongAnswer_IsShortenedToFitTheNotification()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        var ticket = await Tickets().CreateAsync(Ticket("Long"), "player");
        var answer = new string('a', 4000);

        await Tickets().ResolveAsync(ticket.Id, answer, "player");

        await using var check = _database.NewContext();
        Assert.Equal(answer, (await check.SupportTickets.SingleAsync()).Resolution);
        var message = (await check.Notifications.SingleAsync()).Message;
        Assert.Equal(1000, message.Length);
        Assert.EndsWith("…", message);
    }

    [Fact]
    public async Task GetAll_FiltersByStatus_AndNamesTheAssignee()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddUserAsync(_database.Context, "admin");
        var open = await Tickets().CreateAsync(Ticket("Still open"), "player");
        var taken = await Tickets().CreateAsync(Ticket("Being handled", TicketPriority.High), "player");
        await Tickets().AssignAsync(taken.Id, "admin");

        var inProgress = await Tickets().GetAllAsync(status: TicketStatus.InProgress);
        var openOnly = await Tickets().GetAllAsync(status: TicketStatus.Open);
        var all = await Tickets().GetAllAsync();

        var row = Assert.Single(inProgress);
        Assert.Equal(taken.Id, row.Id);
        Assert.Equal("admin", row.AssignedToUserName);
        Assert.Equal(open.Id, Assert.Single(openOnly).Id);
        Assert.Null(openOnly[0].AssignedToUserName);
        Assert.Equal(2, all.Count);
    }

    [Fact]
    public async Task GetCounts_CountsTicketsPerStatus()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        var service = Tickets();
        await service.CreateAsync(Ticket("One"), "player");
        await service.CreateAsync(Ticket("Two"), "player");
        var three = await service.CreateAsync(Ticket("Three"), "player");
        await service.ResolveAsync(three.Id, "Done", "player");

        var counts = await Tickets().GetCountsAsync();

        Assert.Equal(2, counts.Open);
        Assert.Equal(0, counts.InProgress);
        Assert.Equal(1, counts.Resolved);
        Assert.Equal(0, counts.Closed);
    }

    [Fact]
    public async Task Respond_MarksFeedbackReviewed_AndSendsReplyToAuthor()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        var feedback = await Feedback().CreateAsync(FeedbackEntry("Please add a dark theme."), "player");

        var ok = await Feedback().RespondAsync(feedback.Id, "It's in the top bar, try the moon icon!");

        await using var check = _database.NewContext();
        var saved = await check.Feedbacks.SingleAsync();
        Assert.True(ok);
        Assert.True(saved.IsReviewed);
        Assert.NotNull(saved.ReviewedAt);
        Assert.Equal("It's in the top bar, try the moon icon!", saved.AdminResponse);

        var notification = await check.Notifications.SingleAsync();
        Assert.Equal("player", notification.UserId);
        Assert.Equal(NotificationType.SupportReply, notification.Type);
        Assert.Equal("It's in the top bar, try the moon icon!", notification.Message);
    }

    [Fact]
    public async Task Respond_MissingFeedback_ReturnsFalse()
    {
        Assert.False(await Feedback().RespondAsync(42, "Hello"));
        await using var check = _database.NewContext();
        Assert.Equal(0, await check.Notifications.CountAsync());
    }

    [Fact]
    public async Task FeedbackList_FiltersByReviewed_AndCountsUnreviewed()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        var service = Feedback();
        var answered = await service.CreateAsync(FeedbackEntry("Great app"), "player");
        await service.CreateAsync(FeedbackEntry("More games please"), "player");
        await service.RespondAsync(answered.Id, "Thank you!");

        var unreviewed = await Feedback().GetAllAsync(reviewed: false);
        var reviewed = await Feedback().GetAllAsync(reviewed: true);
        var counts = await Feedback().GetCountsAsync();

        Assert.Equal("More games please", Assert.Single(unreviewed).Message);
        Assert.Equal("Thank you!", Assert.Single(reviewed).AdminResponse);
        Assert.Equal(2, counts.Total);
        Assert.Equal(1, counts.Unreviewed);
    }

    [Fact]
    public async Task UserFeedback_ListsOnlyOwnFeedback_NewestFirst_WithReply()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddUserAsync(_database.Context, "other");
        var service = Feedback();
        var first = await service.CreateAsync(FeedbackEntry("First idea"), "player");
        await service.CreateAsync(FeedbackEntry("Second idea"), "player");
        await service.CreateAsync(FeedbackEntry("Not mine"), "other");
        await service.RespondAsync(first.Id, "Thanks, we're on it.");

        var mine = await Feedback().GetUserFeedbackAsync("player");

        Assert.Equal(new[] { "Second idea", "First idea" }, mine.Select(f => f.Message).ToArray());
        Assert.All(mine, f => Assert.Equal("player", f.UserId));
        Assert.False(mine[0].IsReviewed);
        Assert.Null(mine[0].ReviewedAt);
        Assert.True(mine[1].IsReviewed);
        Assert.Equal("Thanks, we're on it.", mine[1].AdminResponse);
        Assert.NotNull(mine[1].ReviewedAt);
    }

    [Fact]
    public async Task UserFeedback_NoFeedback_ReturnsEmptyList()
    {
        await TestData.AddUserAsync(_database.Context, "player");

        Assert.Empty(await Feedback().GetUserFeedbackAsync("player"));
    }
}
