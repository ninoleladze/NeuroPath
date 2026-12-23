using NeuroPath.Core.Models.DTOs.Admin;

namespace NeuroPath.Core.Interfaces;

public interface IFeedbackService
{
    Task<List<FeedbackDto>> GetAllAsync(int page = 1, int pageSize = 20, bool? reviewed = null);
    Task<FeedbackCountsDto> GetCountsAsync();
    Task<List<FeedbackDto>> GetUserFeedbackAsync(string userId);
    Task<FeedbackDto> CreateAsync(CreateFeedbackDto dto, string userId);
    Task<bool> RespondAsync(int id, string response);
}
