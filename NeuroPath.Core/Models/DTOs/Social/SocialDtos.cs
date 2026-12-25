using NeuroPath.Core.Enums;

namespace NeuroPath.Core.Models.DTOs.Social;

public class FriendRequestDto
{
    public int Id { get; set; }
    public string SenderId { get; set; } = string.Empty;
    public string SenderUserName { get; set; } = string.Empty;
    public string? SenderAvatarUrl { get; set; }
    public FriendRequestStatus Status { get; set; }
    public DateTime SentAt { get; set; }
    public string? Message { get; set; }
}

public class SendFriendRequestDto
{
    public string ReceiverId { get; set; } = string.Empty;
    public string? Message { get; set; }
}

public class SentFriendRequestDto
{
    public int Id { get; set; }
    public string ReceiverId { get; set; } = string.Empty;
    public string ReceiverUserName { get; set; } = string.Empty;
    public string? ReceiverAvatarUrl { get; set; }
    public DateTime SentAt { get; set; }
    public string? Message { get; set; }
}

/// <summary>How the caller is related to a user found by <c>GET /api/friends/search</c>.</summary>
public enum FriendRelation { None, Friend, RequestSent, RequestReceived }

public class UserSearchResultDto
{
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public string? AvatarUrl { get; set; }
    public int TotalPoints { get; set; }
    public FriendRelation Relation { get; set; }
    /// <summary>The pending request between the two users, when <see cref="Relation"/> is RequestSent or RequestReceived.</summary>
    public int? RequestId { get; set; }
}

public class FriendshipDto
{
    public string FriendId { get; set; } = string.Empty;
    public string FriendUserName { get; set; } = string.Empty;
    public string? FriendAvatarUrl { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class DirectMessageDto
{
    public int Id { get; set; }
    public string SenderId { get; set; } = string.Empty;
    public string SenderUserName { get; set; } = string.Empty;
    public string ReceiverId { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public DateTime SentAt { get; set; }
    public bool IsRead { get; set; }
}

/// <summary>One row of the inbox: the other person, the latest message between you, and how many of theirs you haven't read.</summary>
public class ConversationDto
{
    public string OtherUserId { get; set; } = string.Empty;
    public string OtherUserName { get; set; } = string.Empty;
    public string? OtherAvatarUrl { get; set; }
    public int LastMessageId { get; set; }
    public string LastMessage { get; set; } = string.Empty;
    public DateTime LastSentAt { get; set; }
    /// <summary>True when the caller wrote the latest message.</summary>
    public bool LastFromMe { get; set; }
    public int UnreadCount { get; set; }
    /// <summary>Only friends can be messaged; an old conversation with someone you removed stays readable.</summary>
    public bool IsFriend { get; set; }
}

public class SendMessageDto
{
    public string ReceiverId { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
}

public class TeamDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? AvatarUrl { get; set; }
    public int MaxMembers { get; set; }
    public int TotalPoints { get; set; }
    public bool IsActive { get; set; }
    public int MemberCount { get; set; }
    public DateTime CreatedAt { get; set; }
    /// <summary>The caller's role in this team; null for guests and non-members.</summary>
    public TeamRole? MyRole { get; set; }
}

public class CreateTeamDto
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int MaxMembers { get; set; } = 10;
}

public class TeamMemberDto
{
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public string? AvatarUrl { get; set; }
    public TeamRole Role { get; set; }
    public DateTime JoinedAt { get; set; }
    public int ContributedPoints { get; set; }
}

public class SetTeamRoleDto
{
    public TeamRole Role { get; set; }
}
