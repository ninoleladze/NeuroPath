using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Models.Domain.Identity;
using NeuroPath.Core.Models.DTOs.Social;
using NeuroPath.Core.Services;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

public class FriendshipServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    [Fact]
    public async Task SendRequest_ToSelf_IsRejected()
    {
        await TestData.AddUserAsync(_database.Context, "alice");

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            new FriendshipService(_database.Context).SendRequestAsync(new SendFriendRequestDto { ReceiverId = "alice" }, "alice"));
    }

    [Fact]
    public async Task SendRequest_WhenReversePending_AcceptsInsteadOfDuplicating()
    {
        await TestData.AddUserAsync(_database.Context, "alice");
        await TestData.AddUserAsync(_database.Context, "bob");
        var service = new FriendshipService(_database.Context);

        await service.SendRequestAsync(new SendFriendRequestDto { ReceiverId = "bob" }, "alice");
        var accepted = await service.SendRequestAsync(new SendFriendRequestDto { ReceiverId = "alice" }, "bob");

        await using var check = _database.NewContext();
        Assert.True(accepted);
        Assert.Equal(1, await check.Friendships.CountAsync());
        Assert.Equal(1, await check.FriendRequests.CountAsync());
        Assert.Equal(FriendRequestStatus.Accepted, (await check.FriendRequests.SingleAsync()).Status);
        Assert.True(await service.AreFriendsAsync("bob", "alice"));
    }

    [Fact]
    public async Task SendRequest_WhenAlreadyFriends_IsRejected()
    {
        await TestData.AddUserAsync(_database.Context, "alice");
        await TestData.AddUserAsync(_database.Context, "bob");
        var service = new FriendshipService(_database.Context);
        await service.SendRequestAsync(new SendFriendRequestDto { ReceiverId = "bob" }, "alice");
        await service.SendRequestAsync(new SendFriendRequestDto { ReceiverId = "alice" }, "bob");

        await Assert.ThrowsAsync<ConflictException>(() =>
            service.SendRequestAsync(new SendFriendRequestDto { ReceiverId = "bob" }, "alice"));
    }

    [Fact]
    public async Task SendRequest_DuplicatePending_ReturnsFalse()
    {
        await TestData.AddUserAsync(_database.Context, "alice");
        await TestData.AddUserAsync(_database.Context, "bob");
        var service = new FriendshipService(_database.Context);

        Assert.True(await service.SendRequestAsync(new SendFriendRequestDto { ReceiverId = "bob" }, "alice"));
        Assert.False(await service.SendRequestAsync(new SendFriendRequestDto { ReceiverId = "bob" }, "alice"));
    }

    [Fact]
    public async Task Search_FindsByPartOfName_StartsWithFirst_AndSkipsSelfPrivateAndBlocked()
    {
        await TestData.AddUserAsync(_database.Context, "alice");
        await TestData.AddUserAsync(_database.Context, "anino");
        await TestData.AddUserAsync(_database.Context, "Nino");
        await TestData.AddUserAsync(_database.Context, "nina");
        var hidden = await TestData.AddUserAsync(_database.Context, "ninja");
        var blocked = await TestData.AddUserAsync(_database.Context, "nino2");
        blocked.IsBlocked = true;
        _database.Context.UserSettings.Add(new UserSettings { UserId = hidden.Id, ProfileVisibility = "private" });
        await _database.Context.SaveChangesAsync();

        var results = await new FriendshipService(_database.Context).SearchUsersAsync("alice", "NIN");

        Assert.Equal(new[] { "nina", "Nino", "anino" }, results.Select(r => r.UserName));
        Assert.All(results, r => Assert.Equal(FriendRelation.None, r.Relation));
    }

    [Fact]
    public async Task Search_WithTooShortTerm_ReturnsNothing()
    {
        await TestData.AddUserAsync(_database.Context, "alice");
        await TestData.AddUserAsync(_database.Context, "bob");

        Assert.Empty(await new FriendshipService(_database.Context).SearchUsersAsync("alice", " b "));
    }

    [Fact]
    public async Task Search_ReportsFriendsAndPendingRequestsInBothDirections()
    {
        foreach (var id in new[] { "me", "user-friend", "user-sent", "user-received", "user-none" })
            await TestData.AddUserAsync(_database.Context, id);
        var service = new FriendshipService(_database.Context);
        await service.SendRequestAsync(new SendFriendRequestDto { ReceiverId = "user-friend" }, "me");
        await service.SendRequestAsync(new SendFriendRequestDto { ReceiverId = "me" }, "user-friend");
        await service.SendRequestAsync(new SendFriendRequestDto { ReceiverId = "user-sent" }, "me");
        await service.SendRequestAsync(new SendFriendRequestDto { ReceiverId = "me" }, "user-received");

        var results = (await service.SearchUsersAsync("me", "user")).ToDictionary(r => r.UserName);

        Assert.Equal(FriendRelation.Friend, results["user-friend"].Relation);
        Assert.Null(results["user-friend"].RequestId);
        Assert.Equal(FriendRelation.RequestSent, results["user-sent"].Relation);
        Assert.NotNull(results["user-sent"].RequestId);
        Assert.Equal(FriendRelation.RequestReceived, results["user-received"].Relation);
        Assert.NotNull(results["user-received"].RequestId);
        Assert.Equal(FriendRelation.None, results["user-none"].Relation);
    }

    [Fact]
    public async Task CancelRequest_OnlyBySender_AndRemovesItFromSentList()
    {
        await TestData.AddUserAsync(_database.Context, "alice");
        await TestData.AddUserAsync(_database.Context, "bob");
        var service = new FriendshipService(_database.Context);
        await service.SendRequestAsync(new SendFriendRequestDto { ReceiverId = "bob" }, "alice");
        var sent = Assert.Single(await service.GetSentRequestsAsync("alice"));
        Assert.Equal("bob", sent.ReceiverUserName);

        Assert.False(await service.CancelRequestAsync(sent.Id, "bob"));
        Assert.True(await service.CancelRequestAsync(sent.Id, "alice"));

        Assert.Empty(await service.GetSentRequestsAsync("alice"));
        Assert.Empty(await service.GetPendingRequestsAsync("bob"));
        await using var check = _database.NewContext();
        Assert.Equal(FriendRequestStatus.Cancelled, (await check.FriendRequests.SingleAsync()).Status);
        // A cancelled request does not block sending a new one later.
        Assert.True(await service.SendRequestAsync(new SendFriendRequestDto { ReceiverId = "bob" }, "alice"));
    }
}
