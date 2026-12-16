using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Interfaces;
using NeuroPath.Core.Models.Domain.Communication;
using NeuroPath.Core.Models.Domain.Social;
using NeuroPath.Core.Models.DTOs.Social;

namespace NeuroPath.Core.Services;

public class FriendshipService : IFriendshipService
{
    /// <summary>Shortest search term that is run; shorter terms return nothing.</summary>
    public const int MinSearchLength = 2;
    public const int MaxSearchResults = 25;

    private readonly INeuroPathDbContext _db;

    public FriendshipService(INeuroPathDbContext db) => _db = db;

    public async Task<List<FriendshipDto>> GetFriendsAsync(string userId)
    {
        var initiated = await _db.Friendships.AsNoTracking()
            .Where(f => f.UserId == userId)
            .Select(f => new FriendshipDto { FriendId = f.FriendId, FriendUserName = f.Friend.UserName!, FriendAvatarUrl = f.Friend.AvatarUrl, CreatedAt = f.CreatedAt })
            .ToListAsync();
        var received = await _db.Friendships.AsNoTracking()
            .Where(f => f.FriendId == userId)
            .Select(f => new FriendshipDto { FriendId = f.UserId, FriendUserName = f.User.UserName!, FriendAvatarUrl = f.User.AvatarUrl, CreatedAt = f.CreatedAt })
            .ToListAsync();

        return initiated.Concat(received).OrderBy(f => f.FriendUserName).ToList();
    }

    public async Task<bool> SendRequestAsync(SendFriendRequestDto dto, string senderId)
    {
        if (dto.ReceiverId == senderId)
            throw new BusinessRuleException("You cannot send a friend request to yourself.");
        if (!await _db.Users.AnyAsync(u => u.Id == dto.ReceiverId && u.IsActive && !u.IsBlocked))
            throw new NotFoundException("User not found.");
        if (await AreFriendsAsync(senderId, dto.ReceiverId))
            throw new ConflictException("You are already friends.");

        var pending = await _db.FriendRequests.FirstOrDefaultAsync(r =>
            r.Status == FriendRequestStatus.Pending &&
            ((r.SenderId == senderId && r.ReceiverId == dto.ReceiverId) || (r.SenderId == dto.ReceiverId && r.ReceiverId == senderId)));

        if (pending != null)
        {
            if (pending.SenderId == senderId) return false;
            return await AcceptRequestAsync(pending.Id, senderId);
        }

        var senderName = await _db.Users.Where(u => u.Id == senderId).Select(u => u.UserName).FirstOrDefaultAsync() ?? string.Empty;
        var request = new FriendRequest { SenderId = senderId, ReceiverId = dto.ReceiverId, Message = dto.Message };
        _db.FriendRequests.Add(request);
        _db.Notifications.Add(new Notification
        {
            UserId = dto.ReceiverId,
            Title = "New friend request",
            Message = $"{senderName} wants to be your friend.",
            Type = NotificationType.FriendRequest,
            ReferenceType = nameof(FriendRequest)
        });
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<List<FriendRequestDto>> GetPendingRequestsAsync(string userId)
        => await _db.FriendRequests.AsNoTracking()
            .Where(r => r.ReceiverId == userId && r.Status == FriendRequestStatus.Pending)
            .OrderByDescending(r => r.SentAt)
            .Select(r => new FriendRequestDto
            {
                Id = r.Id,
                SenderId = r.SenderId,
                SenderUserName = r.Sender.UserName!,
                SenderAvatarUrl = r.Sender.AvatarUrl,
                Status = r.Status,
                SentAt = r.SentAt,
                Message = r.Message
            })
            .ToListAsync();

    public async Task<List<SentFriendRequestDto>> GetSentRequestsAsync(string userId)
        => await _db.FriendRequests.AsNoTracking()
            .Where(r => r.SenderId == userId && r.Status == FriendRequestStatus.Pending)
            .OrderByDescending(r => r.SentAt)
            .Select(r => new SentFriendRequestDto
            {
                Id = r.Id,
                ReceiverId = r.ReceiverId,
                ReceiverUserName = r.Receiver.UserName!,
                ReceiverAvatarUrl = r.Receiver.AvatarUrl,
                SentAt = r.SentAt,
                Message = r.Message
            })
            .ToListAsync();

    public async Task<bool> CancelRequestAsync(int requestId, string userId)
        => await _db.FriendRequests
            .Where(r => r.Id == requestId && r.SenderId == userId && r.Status == FriendRequestStatus.Pending)
            .ExecuteUpdateAsync(s => s
                .SetProperty(r => r.Status, FriendRequestStatus.Cancelled)
                .SetProperty(r => r.RespondedAt, DateTime.UtcNow)) > 0;

    /// <summary>
    /// Finds active users by user name (case-insensitive, names that start with the term first) and says how
    /// the caller is related to each. Users with a private profile and the caller are never returned.
    /// </summary>
    public async Task<List<UserSearchResultDto>> SearchUsersAsync(string userId, string query, int limit = 10)
    {
        var term = (query ?? string.Empty).Trim();
        if (term.Length < MinSearchLength) return new List<UserSearchResultDto>();
        var normalized = term.ToUpperInvariant();
        limit = Math.Clamp(limit, 1, MaxSearchResults);

        var users = await _db.Users.AsNoTracking()
            .Where(u => u.Id != userId && u.IsActive && !u.IsBlocked
                && u.NormalizedUserName != null && u.NormalizedUserName.Contains(normalized)
                && (u.UserSettings == null || u.UserSettings.ProfileVisibility != "private"))
            .OrderBy(u => u.NormalizedUserName!.StartsWith(normalized) ? 0 : 1)
            .ThenBy(u => u.NormalizedUserName)
            .Take(limit)
            .Select(u => new UserSearchResultDto { UserId = u.Id, UserName = u.UserName!, AvatarUrl = u.AvatarUrl, TotalPoints = u.TotalPoints })
            .ToListAsync();
        if (users.Count == 0) return users;

        var ids = users.Select(u => u.UserId).ToList();
        var friendIds = await _db.Friendships.AsNoTracking()
            .Where(f => (f.UserId == userId && ids.Contains(f.FriendId)) || (f.FriendId == userId && ids.Contains(f.UserId)))
            .Select(f => f.UserId == userId ? f.FriendId : f.UserId)
            .ToListAsync();
        var pending = await _db.FriendRequests.AsNoTracking()
            .Where(r => r.Status == FriendRequestStatus.Pending &&
                ((r.SenderId == userId && ids.Contains(r.ReceiverId)) || (r.ReceiverId == userId && ids.Contains(r.SenderId))))
            .Select(r => new { r.Id, r.SenderId, r.ReceiverId })
            .ToListAsync();

        foreach (var user in users)
        {
            if (friendIds.Contains(user.UserId))
            {
                user.Relation = FriendRelation.Friend;
                continue;
            }
            var sent = pending.FirstOrDefault(r => r.SenderId == userId && r.ReceiverId == user.UserId);
            var received = pending.FirstOrDefault(r => r.SenderId == user.UserId && r.ReceiverId == userId);
            if (sent != null)
            {
                user.Relation = FriendRelation.RequestSent;
                user.RequestId = sent.Id;
            }
            else if (received != null)
            {
                user.Relation = FriendRelation.RequestReceived;
                user.RequestId = received.Id;
            }
        }
        return users;
    }

    public async Task<bool> AcceptRequestAsync(int requestId, string userId)
    {
        var request = await _db.FriendRequests.FirstOrDefaultAsync(r => r.Id == requestId && r.ReceiverId == userId && r.Status == FriendRequestStatus.Pending);
        if (request == null) return false;

        request.Status = FriendRequestStatus.Accepted;
        request.RespondedAt = DateTime.UtcNow;
        if (!await AreFriendsAsync(request.SenderId, request.ReceiverId))
            _db.Friendships.Add(new Friendship { UserId = request.SenderId, FriendId = request.ReceiverId });
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<bool> RejectRequestAsync(int requestId, string userId)
        => await _db.FriendRequests
            .Where(r => r.Id == requestId && r.ReceiverId == userId && r.Status == FriendRequestStatus.Pending)
            .ExecuteUpdateAsync(s => s
                .SetProperty(r => r.Status, FriendRequestStatus.Rejected)
                .SetProperty(r => r.RespondedAt, DateTime.UtcNow)) > 0;

    public async Task<bool> RemoveFriendAsync(string userId, string friendId)
        => await _db.Friendships
            .Where(f => (f.UserId == userId && f.FriendId == friendId) || (f.UserId == friendId && f.FriendId == userId))
            .ExecuteDeleteAsync() > 0;

    public Task<bool> AreFriendsAsync(string userId, string otherUserId)
        => _db.Friendships.AnyAsync(f => (f.UserId == userId && f.FriendId == otherUserId) || (f.UserId == otherUserId && f.FriendId == userId));
}
