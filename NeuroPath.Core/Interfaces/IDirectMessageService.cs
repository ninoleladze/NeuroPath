using NeuroPath.Core.Models.DTOs.Social;

namespace NeuroPath.Core.Interfaces;

public interface IDirectMessageService
{
    Task<List<DirectMessageDto>> GetConversationAsync(string userId, string otherUserId, int page = 1, int pageSize = 50);
    /// <summary>The caller's conversations, newest first: the other person, the latest message and the unread count.</summary>
    Task<List<ConversationDto>> GetRecentConversationsAsync(string userId, int limit = 20);
    /// <summary>Messages sent to the caller that they haven't read yet, across all conversations.</summary>
    Task<int> GetUnreadCountAsync(string userId);
    Task<DirectMessageDto> SendAsync(SendMessageDto dto, string senderId);
    Task<bool> MarkReadAsync(int messageId, string userId);
    /// <summary>Marks every unread message from <paramref name="otherUserId"/> to the caller as read; returns how many changed.</summary>
    Task<int> MarkConversationReadAsync(string userId, string otherUserId);
}
