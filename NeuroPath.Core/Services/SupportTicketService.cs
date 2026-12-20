using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Common;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Interfaces;
using NeuroPath.Core.Models.Domain.Admin;
using NeuroPath.Core.Models.Domain.Communication;
using NeuroPath.Core.Models.DTOs.Admin;

namespace NeuroPath.Core.Services;

public class SupportTicketService : ISupportTicketService
{
    private readonly INeuroPathDbContext _db;

    public SupportTicketService(INeuroPathDbContext db) => _db = db;

    /// <summary>Longest text a notification message can hold (see NotificationConfiguration).</summary>
    private const int NotificationMessageMax = 1000;

    public async Task<List<SupportTicketDto>> GetAllAsync(int page = 1, int pageSize = 20, TicketStatus? status = null)
    {
        var (skip, take) = Paging.Normalize(page, pageSize);
        var query = _db.SupportTickets.AsNoTracking();
        if (status.HasValue)
            query = query.Where(t => t.Status == status.Value);

        return await query
            .OrderBy(t => t.Status).ThenByDescending(t => t.Priority).ThenBy(t => t.CreatedAt)
            .Skip(skip).Take(take)
            .Select(t => new SupportTicketDto
            {
                Id = t.Id,
                UserId = t.UserId,
                UserName = t.User.UserName!,
                Subject = t.Subject,
                Description = t.Description,
                Priority = t.Priority,
                Status = t.Status,
                AssignedToUserId = t.AssignedToUserId,
                AssignedToUserName = t.AssignedTo != null ? t.AssignedTo.UserName : null,
                Resolution = t.Resolution,
                CreatedAt = t.CreatedAt,
                ResolvedAt = t.ResolvedAt
            })
            .ToListAsync();
    }

    public async Task<SupportTicketCountsDto> GetCountsAsync()
    {
        var counts = await _db.SupportTickets.AsNoTracking()
            .GroupBy(t => t.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync();

        int Count(TicketStatus status) => counts.FirstOrDefault(c => c.Status == status)?.Count ?? 0;
        return new SupportTicketCountsDto
        {
            Open = Count(TicketStatus.Open),
            InProgress = Count(TicketStatus.InProgress),
            Resolved = Count(TicketStatus.Resolved),
            Closed = Count(TicketStatus.Closed)
        };
    }

    public async Task<List<SupportTicketDto>> GetUserTicketsAsync(string userId)
        => await _db.SupportTickets.AsNoTracking()
            .Where(t => t.UserId == userId)
            .OrderByDescending(t => t.CreatedAt)
            .Select(t => new SupportTicketDto
            {
                Id = t.Id,
                UserId = t.UserId,
                UserName = t.User.UserName!,
                Subject = t.Subject,
                Description = t.Description,
                Priority = t.Priority,
                Status = t.Status,
                Resolution = t.Resolution,
                CreatedAt = t.CreatedAt,
                ResolvedAt = t.ResolvedAt
            })
            .ToListAsync();

    public async Task<SupportTicketDto> CreateAsync(CreateSupportTicketDto dto, string userId)
    {
        var ticket = new SupportTicket { UserId = userId, Subject = dto.Subject, Description = dto.Description, Priority = dto.Priority };
        _db.SupportTickets.Add(ticket);
        await _db.SaveChangesAsync();

        var userName = await _db.Users.Where(u => u.Id == userId).Select(u => u.UserName).FirstOrDefaultAsync();
        return new SupportTicketDto
        {
            Id = ticket.Id,
            UserId = userId,
            UserName = userName ?? string.Empty,
            Subject = ticket.Subject,
            Description = ticket.Description,
            Priority = ticket.Priority,
            Status = ticket.Status,
            CreatedAt = ticket.CreatedAt
        };
    }

    public async Task<bool> AssignAsync(int id, string assigneeUserId)
    {
        if (!await _db.Users.AnyAsync(u => u.Id == assigneeUserId))
            throw new NotFoundException("Assignee not found.");

        return await _db.SupportTickets
            .Where(t => t.Id == id && t.Status != TicketStatus.Closed)
            .ExecuteUpdateAsync(s => s
                .SetProperty(t => t.AssignedToUserId, assigneeUserId)
                .SetProperty(t => t.Status, TicketStatus.InProgress)
                .SetProperty(t => t.UpdatedAt, DateTime.UtcNow)) > 0;
    }

    /// <summary>
    /// Saves the answer, marks the ticket resolved and tells its author through a notification
    /// (they read the full answer under "Your requests" on the Help page).
    /// </summary>
    public async Task<bool> ResolveAsync(int id, string resolution, string resolverUserId)
    {
        var ticket = await _db.SupportTickets.FirstOrDefaultAsync(t => t.Id == id && t.Status != TicketStatus.Closed);
        if (ticket == null) return false;

        var now = DateTime.UtcNow;
        var wasResolved = ticket.Status == TicketStatus.Resolved;
        ticket.Resolution = resolution;
        ticket.Status = TicketStatus.Resolved;
        ticket.AssignedToUserId ??= resolverUserId;
        ticket.ResolvedAt = now;
        ticket.UpdatedAt = now;

        _db.Notifications.Add(new Notification
        {
            UserId = ticket.UserId,
            Title = wasResolved ? "Your support request was updated" : "Your support request was answered",
            Message = Truncate($"\"{ticket.Subject}\": {resolution}", NotificationMessageMax),
            Type = NotificationType.SupportReply,
            ReferenceId = ticket.Id,
            ReferenceType = nameof(SupportTicket)
        });

        await _db.SaveChangesAsync();
        return true;
    }

    private static string Truncate(string value, int max)
        => value.Length <= max ? value : value[..(max - 1)].TrimEnd() + "…";
}
