using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Common;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Interfaces;
using NeuroPath.Core.Models.Domain.Admin;
using NeuroPath.Core.Models.Domain.Communication;
using NeuroPath.Core.Models.DTOs.Admin;

namespace NeuroPath.Core.Services;

public class ReportService : IReportService
{
    public static readonly string[] ReportableTypes = { "Comment", "Article", "Exercise", "Team", "User" };

    /// <summary>Longest comment excerpt shown as a report's target name.</summary>
    private const int ExcerptMax = 120;

    private readonly INeuroPathDbContext _db;

    public ReportService(INeuroPathDbContext db) => _db = db;

    /// <summary>Reports for the admin screen: pending first, newest first, optionally one status only.</summary>
    public async Task<List<ReportDto>> GetAllAsync(int page = 1, int pageSize = 20, ReportStatus? status = null)
    {
        var (skip, take) = Paging.Normalize(page, pageSize);
        var query = _db.Reports.AsNoTracking();
        if (status.HasValue) query = query.Where(r => r.Status == status.Value);

        var reports = await query
            .OrderBy(r => r.Status).ThenByDescending(r => r.CreatedAt).ThenByDescending(r => r.Id)
            .Skip(skip).Take(take)
            .Select(r => new ReportDto
            {
                Id = r.Id,
                ReporterUserId = r.ReporterUserId,
                ReporterUserName = r.Reporter.UserName!,
                ReportedEntityType = r.ReportedEntityType,
                ReportedEntityId = r.ReportedEntityId,
                Reason = r.Reason,
                Description = r.Description,
                Status = r.Status,
                ReviewNotes = r.ReviewNotes,
                ReviewedByUserName = r.ReviewedBy != null ? r.ReviewedBy.UserName : null,
                CreatedAt = r.CreatedAt,
                ReviewedAt = r.ReviewedAt
            })
            .ToListAsync();

        await FillTargetNamesAsync(reports);
        return reports;
    }

    public async Task<ReportCountsDto> GetCountsAsync()
    {
        var counts = await _db.Reports.AsNoTracking()
            .GroupBy(r => r.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync();

        int Of(ReportStatus status) => counts.FirstOrDefault(c => c.Status == status)?.Count ?? 0;
        return new ReportCountsDto
        {
            Pending = Of(ReportStatus.Pending),
            Reviewed = Of(ReportStatus.Reviewed),
            Resolved = Of(ReportStatus.Resolved),
            Dismissed = Of(ReportStatus.Dismissed)
        };
    }

    public async Task<ReportDto> CreateAsync(CreateReportDto dto, string userId)
    {
        var type = ReportableTypes.FirstOrDefault(t => string.Equals(t, dto.ReportedEntityType, StringComparison.OrdinalIgnoreCase))
            ?? throw new BusinessRuleException($"Reported entity type must be one of: {string.Join(", ", ReportableTypes)}.");

        if (!await TargetExistsAsync(type, dto.ReportedEntityId))
            throw new NotFoundException($"{type} {dto.ReportedEntityId} was not found.");

        if (await _db.Reports.AnyAsync(r => r.ReporterUserId == userId && r.ReportedEntityType == type
            && r.ReportedEntityId == dto.ReportedEntityId && r.Status == ReportStatus.Pending))
            throw new ConflictException("You have already reported this item.");

        var report = new Report
        {
            ReporterUserId = userId,
            ReportedEntityType = type,
            ReportedEntityId = dto.ReportedEntityId,
            Reason = dto.Reason,
            Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim()
        };
        _db.Reports.Add(report);
        await _db.SaveChangesAsync();

        var userName = await _db.Users.Where(u => u.Id == userId).Select(u => u.UserName).FirstOrDefaultAsync();
        return new ReportDto
        {
            Id = report.Id,
            ReporterUserId = userId,
            ReporterUserName = userName ?? string.Empty,
            ReportedEntityType = report.ReportedEntityType,
            ReportedEntityId = report.ReportedEntityId,
            Reason = report.Reason,
            Description = report.Description,
            Status = report.Status,
            CreatedAt = report.CreatedAt
        };
    }

    /// <summary>
    /// Saves an admin's decision. When a report is first closed (Resolved or Dismissed), the reporter gets a
    /// "thanks" notification; review notes stay internal to admins.
    /// </summary>
    public async Task<bool> ReviewAsync(int id, ReviewReportDto dto, string reviewerId)
    {
        var report = await _db.Reports.FirstOrDefaultAsync(r => r.Id == id);
        if (report == null) return false;

        var wasClosed = IsClosed(report.Status);
        report.Status = dto.Status;
        report.ReviewNotes = string.IsNullOrWhiteSpace(dto.ReviewNotes) ? null : dto.ReviewNotes.Trim();
        report.ReviewedByUserId = reviewerId;
        report.ReviewedAt = DateTime.UtcNow;

        if (!wasClosed && IsClosed(dto.Status))
        {
            var what = await TargetNameAsync(report.ReportedEntityType, report.ReportedEntityId) is { } name
                ? $"the {report.ReportedEntityType.ToLowerInvariant()} \"{name}\""
                : $"the {report.ReportedEntityType.ToLowerInvariant()} you reported";
            _db.Notifications.Add(new Notification
            {
                UserId = report.ReporterUserId,
                Title = "Thanks for your report",
                Message = dto.Status == ReportStatus.Resolved
                    ? $"We looked into {what} and took action."
                    : $"We looked into {what} and found nothing against our rules.",
                Type = NotificationType.SupportReply,
                ReferenceId = report.Id,
                ReferenceType = nameof(Report)
            });
        }

        await _db.SaveChangesAsync();
        return true;
    }

    private static bool IsClosed(ReportStatus status) => status is ReportStatus.Resolved or ReportStatus.Dismissed;

    private Task<bool> TargetExistsAsync(string type, int id) => type switch
    {
        "Comment" => _db.Comments.AnyAsync(c => c.Id == id),
        "Article" => _db.Articles.AnyAsync(a => a.Id == id),
        "Exercise" => _db.Exercises.AnyAsync(e => e.Id == id),
        "Team" => _db.Teams.AnyAsync(t => t.Id == id),
        "User" => Task.FromResult(true),
        _ => Task.FromResult(false)
    };

    private async Task<string?> TargetNameAsync(string type, int id)
        => (await TargetNamesAsync(type, new List<int> { id })).GetValueOrDefault(id);

    /// <summary>Looks up the reported items' names with one query per type on the page.</summary>
    private async Task FillTargetNamesAsync(List<ReportDto> reports)
    {
        foreach (var group in reports.GroupBy(r => r.ReportedEntityType))
        {
            var names = await TargetNamesAsync(group.Key, group.Select(r => r.ReportedEntityId).Distinct().ToList());
            foreach (var report in group)
                report.TargetName = names.GetValueOrDefault(report.ReportedEntityId);
        }
    }

    private async Task<Dictionary<int, string>> TargetNamesAsync(string type, List<int> ids)
    {
        switch (type)
        {
            case "Comment":
                var comments = await _db.Comments.AsNoTracking().Where(c => ids.Contains(c.Id))
                    .Select(c => new { c.Id, c.Content }).ToListAsync();
                return comments.ToDictionary(c => c.Id, c => Excerpt(c.Content));
            case "Article":
                return await _db.Articles.AsNoTracking().Where(a => ids.Contains(a.Id)).ToDictionaryAsync(a => a.Id, a => a.Title);
            case "Exercise":
                return await _db.Exercises.AsNoTracking().Where(e => ids.Contains(e.Id)).ToDictionaryAsync(e => e.Id, e => e.Title);
            case "Team":
                return await _db.Teams.AsNoTracking().Where(t => ids.Contains(t.Id)).ToDictionaryAsync(t => t.Id, t => t.Name);
            default:
                return new Dictionary<int, string>();
        }
    }

    private static string Excerpt(string text)
    {
        var flat = string.Join(' ', text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        return flat.Length <= ExcerptMax ? flat : flat[..(ExcerptMax - 1)].TrimEnd() + "…";
    }
}
