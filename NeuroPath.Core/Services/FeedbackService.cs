using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Common;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Interfaces;
using NeuroPath.Core.Models.Domain.Admin;
using NeuroPath.Core.Models.Domain.Communication;
using NeuroPath.Core.Models.DTOs.Admin;

namespace NeuroPath.Core.Services;

public class FeedbackService : IFeedbackService
{
    private readonly INeuroPathDbContext _db;

    public FeedbackService(INeuroPathDbContext db) => _db = db;

    /// <summary>Longest text a notification message can hold (see NotificationConfiguration).</summary>
    private const int NotificationMessageMax = 1000;

    public async Task<List<FeedbackDto>> GetAllAsync(int page = 1, int pageSize = 20, bool? reviewed = null)
    {
        var (skip, take) = Paging.Normalize(page, pageSize);
        var query = _db.Feedbacks.AsNoTracking();
        if (reviewed.HasValue)
            query = query.Where(f => f.IsReviewed == reviewed.Value);

        return await query
            .OrderByDescending(f => f.CreatedAt)
            .Skip(skip).Take(take)
            .Select(f => new FeedbackDto
            {
                Id = f.Id,
                UserId = f.UserId,
                UserName = f.User.UserName!,
                Subject = f.Subject,
                Message = f.Message,
                Rating = f.Rating,
                Category = f.Category,
                IsReviewed = f.IsReviewed,
                AdminResponse = f.AdminResponse,
                CreatedAt = f.CreatedAt,
                ReviewedAt = f.ReviewedAt
            })
            .ToListAsync();
    }

    /// <summary>Longest list of past feedback a user gets back on the Help page.</summary>
    private const int UserFeedbackMax = 50;

    /// <summary>The user's own feedback, newest first, with the admin's reply when there is one.</summary>
    public async Task<List<FeedbackDto>> GetUserFeedbackAsync(string userId)
        => await _db.Feedbacks.AsNoTracking()
            .Where(f => f.UserId == userId)
            .OrderByDescending(f => f.CreatedAt)
            .ThenByDescending(f => f.Id)
            .Take(UserFeedbackMax)
            .Select(f => new FeedbackDto
            {
                Id = f.Id,
                UserId = f.UserId,
                UserName = f.User.UserName!,
                Subject = f.Subject,
                Message = f.Message,
                Rating = f.Rating,
                Category = f.Category,
                IsReviewed = f.IsReviewed,
                AdminResponse = f.AdminResponse,
                CreatedAt = f.CreatedAt,
                ReviewedAt = f.ReviewedAt
            })
            .ToListAsync();

    public async Task<FeedbackCountsDto> GetCountsAsync() => new()
    {
        Total = await _db.Feedbacks.CountAsync(),
        Unreviewed = await _db.Feedbacks.CountAsync(f => !f.IsReviewed)
    };

    public async Task<FeedbackDto> CreateAsync(CreateFeedbackDto dto, string userId)
    {
        var feedback = new Feedback { UserId = userId, Subject = dto.Subject, Message = dto.Message, Rating = dto.Rating, Category = dto.Category };
        _db.Feedbacks.Add(feedback);
        await _db.SaveChangesAsync();

        var userName = await _db.Users.Where(u => u.Id == userId).Select(u => u.UserName).FirstOrDefaultAsync();
        return new FeedbackDto
        {
            Id = feedback.Id,
            UserId = userId,
            UserName = userName ?? string.Empty,
            Subject = feedback.Subject,
            Message = feedback.Message,
            Rating = feedback.Rating,
            Category = feedback.Category,
            IsReviewed = feedback.IsReviewed,
            CreatedAt = feedback.CreatedAt
        };
    }

    /// <summary>
    /// Saves the admin's reply, marks the feedback reviewed and sends the reply to its author as a
    /// notification (the reply is also listed under "Your feedback" on the Help page).
    /// </summary>
    public async Task<bool> RespondAsync(int id, string response)
    {
        var feedback = await _db.Feedbacks.FirstOrDefaultAsync(f => f.Id == id);
        if (feedback == null) return false;

        feedback.AdminResponse = response;
        feedback.IsReviewed = true;
        feedback.ReviewedAt = DateTime.UtcNow;

        _db.Notifications.Add(new Notification
        {
            UserId = feedback.UserId,
            Title = "Thanks for your feedback",
            Message = Truncate(response, NotificationMessageMax),
            Type = NotificationType.SupportReply,
            ReferenceId = feedback.Id,
            ReferenceType = nameof(Feedback)
        });

        await _db.SaveChangesAsync();
        return true;
    }

    private static string Truncate(string value, int max)
        => value.Length <= max ? value : value[..(max - 1)].TrimEnd() + "…";
}
