using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Models.DTOs.Social;
using NeuroPath.Core.Services;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

public class DirectMessageServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    private DirectMessageService Service() => new(_database.Context, new FriendshipService(_database.Context));

    private async Task MakeFriendsAsync(string a, string b)
    {
        var friendships = new FriendshipService(_database.Context);
        await friendships.SendRequestAsync(new SendFriendRequestDto { ReceiverId = b }, a);
        await friendships.SendRequestAsync(new SendFriendRequestDto { ReceiverId = a }, b);
    }

    [Fact]
    public async Task Send_ToSomeoneWhoIsNotAFriend_IsForbidden()
    {
        await TestData.AddUserAsync(_database.Context, "alice");
        await TestData.AddUserAsync(_database.Context, "bob");

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            Service().SendAsync(new SendMessageDto { ReceiverId = "bob", Content = "hi" }, "alice"));
    }

    [Fact]
    public async Task Send_ToFriend_StoresTrimmedMessage_AndNotifiesReceiver()
    {
        await TestData.AddUserAsync(_database.Context, "alice");
        await TestData.AddUserAsync(_database.Context, "bob");
        await MakeFriendsAsync("alice", "bob");

        var sent = await Service().SendAsync(new SendMessageDto { ReceiverId = "bob", Content = "  hello  " }, "alice");

        await using var check = _database.NewContext();
        Assert.Equal("hello", sent.Content);
        Assert.Equal("hello", (await check.DirectMessages.SingleAsync()).Content);
        Assert.True(await check.Notifications.AnyAsync(n => n.UserId == "bob" && n.Type == NotificationType.MessageReceived));
    }

    [Fact]
    public async Task Conversations_ShowOtherPerson_LatestMessage_AndUnreadCount()
    {
        await TestData.AddUserAsync(_database.Context, "alice");
        await TestData.AddUserAsync(_database.Context, "bob");
        await TestData.AddUserAsync(_database.Context, "carol");
        await MakeFriendsAsync("alice", "bob");
        await MakeFriendsAsync("alice", "carol");
        var service = Service();

        await service.SendAsync(new SendMessageDto { ReceiverId = "alice", Content = "one" }, "bob");
        await service.SendAsync(new SendMessageDto { ReceiverId = "alice", Content = "two" }, "bob");
        await service.SendAsync(new SendMessageDto { ReceiverId = "carol", Content = "hey carol" }, "alice");

        var inbox = await service.GetRecentConversationsAsync("alice");

        Assert.Equal(2, inbox.Count);
        var bob = inbox.Single(c => c.OtherUserId == "bob");
        Assert.Equal("bob", bob.OtherUserName);
        Assert.Equal("two", bob.LastMessage);
        Assert.False(bob.LastFromMe);
        Assert.Equal(2, bob.UnreadCount);
        Assert.True(bob.IsFriend);

        // Alice wrote the latest message to Carol, so the row is about Carol, not about Alice.
        var carol = inbox.Single(c => c.OtherUserId == "carol");
        Assert.Equal("carol", carol.OtherUserName);
        Assert.True(carol.LastFromMe);
        Assert.Equal(0, carol.UnreadCount);

        Assert.Equal(2, await service.GetUnreadCountAsync("alice"));
        Assert.Equal(1, await service.GetUnreadCountAsync("carol"));
    }

    [Fact]
    public async Task Conversations_WithFormerFriend_StayListed_ButAreNotMarkedAsFriend()
    {
        await TestData.AddUserAsync(_database.Context, "alice");
        await TestData.AddUserAsync(_database.Context, "bob");
        await MakeFriendsAsync("alice", "bob");
        await Service().SendAsync(new SendMessageDto { ReceiverId = "bob", Content = "bye" }, "alice");
        await new FriendshipService(_database.Context).RemoveFriendAsync("alice", "bob");

        var inbox = await Service().GetRecentConversationsAsync("bob");

        Assert.False(Assert.Single(inbox).IsFriend);
    }

    [Fact]
    public async Task MarkConversationRead_OnlyMarksMessagesFromThatPersonToMe()
    {
        await TestData.AddUserAsync(_database.Context, "alice");
        await TestData.AddUserAsync(_database.Context, "bob");
        await TestData.AddUserAsync(_database.Context, "carol");
        await MakeFriendsAsync("alice", "bob");
        await MakeFriendsAsync("alice", "carol");
        var service = Service();
        await service.SendAsync(new SendMessageDto { ReceiverId = "alice", Content = "from bob 1" }, "bob");
        await service.SendAsync(new SendMessageDto { ReceiverId = "alice", Content = "from bob 2" }, "bob");
        await service.SendAsync(new SendMessageDto { ReceiverId = "alice", Content = "from carol" }, "carol");
        await service.SendAsync(new SendMessageDto { ReceiverId = "bob", Content = "to bob" }, "alice");

        var marked = await service.MarkConversationReadAsync("alice", "bob");

        Assert.Equal(2, marked);
        Assert.Equal(1, await service.GetUnreadCountAsync("alice"));
        // Alice reading Bob's messages doesn't mark her own message to Bob as read.
        Assert.Equal(1, await service.GetUnreadCountAsync("bob"));
        Assert.Equal(0, await service.MarkConversationReadAsync("alice", "bob"));
    }
}
