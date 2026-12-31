using NeuroPath.Core.Enums;

namespace NeuroPath.Core.Models.DTOs.Admin;

public class ActivityLogDto
{
    public int Id { get; set; }
    public string? UserId { get; set; }
    public string? UserName { get; set; }
    public ActivityType ActivityType { get; set; }
    public string Description { get; set; } = string.Empty;
    public string? EntityType { get; set; }
    public int? EntityId { get; set; }
    public string? IpAddress { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class ReportDto
{
    public int Id { get; set; }
    public string ReporterUserId { get; set; } = string.Empty;
    public string ReporterUserName { get; set; } = string.Empty;
    public string ReportedEntityType { get; set; } = string.Empty;
    public int ReportedEntityId { get; set; }
    public ReportReason Reason { get; set; }
    public string? Description { get; set; }
    public ReportStatus Status { get; set; }
    public string? ReviewNotes { get; set; }
    public string? ReviewedByUserName { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? ReviewedAt { get; set; }
    /// <summary>Name, title or a short excerpt of the reported item; null when it no longer exists or has no name (User).</summary>
    public string? TargetName { get; set; }
}

/// <summary>How many reports are in each status; drives the admin reports filter chips.</summary>
public class ReportCountsDto
{
    public int Pending { get; set; }
    public int Reviewed { get; set; }
    public int Resolved { get; set; }
    public int Dismissed { get; set; }
}

public class CreateReportDto
{
    public string ReportedEntityType { get; set; } = string.Empty;
    public int ReportedEntityId { get; set; }
    public ReportReason Reason { get; set; }
    public string? Description { get; set; }
}

public class ReviewReportDto
{
    public ReportStatus Status { get; set; }
    public string? ReviewNotes { get; set; }
}

public class FeedbackDto
{
    public int Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public int? Rating { get; set; }
    public string Category { get; set; } = string.Empty;
    public bool IsReviewed { get; set; }
    public string? AdminResponse { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? ReviewedAt { get; set; }
}

public class CreateFeedbackDto
{
    public string Subject { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public int? Rating { get; set; }
    public string Category { get; set; } = "General";
}

public class FaqCategoryDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public int DisplayOrder { get; set; }
    public List<FaqDto> Faqs { get; set; } = new();
}

public class FaqDto
{
    public int Id { get; set; }
    public int FaqCategoryId { get; set; }
    public string Question { get; set; } = string.Empty;
    public string Answer { get; set; } = string.Empty;
    public int DisplayOrder { get; set; }
    public int ViewCount { get; set; }
    public bool IsPublished { get; set; } = true;
}

public class CreateFaqDto
{
    public int FaqCategoryId { get; set; }
    public string Question { get; set; } = string.Empty;
    public string Answer { get; set; } = string.Empty;
    public int DisplayOrder { get; set; }
    /// <summary>Hidden questions stay in the admin list but are left out of the public Help page.</summary>
    public bool IsPublished { get; set; } = true;
}

public class SaveFaqCategoryDto
{
    public string Name { get; set; } = string.Empty;
    public int DisplayOrder { get; set; }
}

public class SupportTicketDto
{
    public int Id { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public TicketPriority Priority { get; set; }
    public TicketStatus Status { get; set; }
    public string? AssignedToUserId { get; set; }
    public string? AssignedToUserName { get; set; }
    public string? Resolution { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? ResolvedAt { get; set; }
}

public class CreateSupportTicketDto
{
    public string Subject { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public TicketPriority Priority { get; set; } = TicketPriority.Medium;
}

public class NotificationDto
{
    public int Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string Type { get; set; } = string.Empty;
    public bool IsRead { get; set; }
    public DateTime CreatedAt { get; set; }
    public int? ReferenceId { get; set; }
    public string? ReferenceType { get; set; }
}

public class WeeklyChallengeDto
{
    public int Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public int TargetExerciseCount { get; set; }
    public int TargetPoints { get; set; }
    public decimal? TargetAccuracy { get; set; }
    public int BonusPoints { get; set; }
    public int? MaxParticipants { get; set; }
    public bool IsActive { get; set; }
    public bool IsTeamChallenge { get; set; }
    public string? ImageUrl { get; set; }
    public int ParticipantCount { get; set; }
    /// <summary>Participants (players or teams) who reached every target.</summary>
    public int CompletedCount { get; set; }
}

/// <summary>A challenge the current user joined, with how far they got.</summary>
public class MyChallengeDto
{
    public WeeklyChallengeDto Challenge { get; set; } = new();
    public DateTime JoinedAt { get; set; }
    public int CompletedExercises { get; set; }
    public int EarnedPoints { get; set; }
    public decimal CurrentAccuracy { get; set; }
    public string Status { get; set; } = string.Empty;
    public DateTime? CompletedAt { get; set; }
}

public class CreateWeeklyChallengeDto
{
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public int TargetExerciseCount { get; set; }
    public int TargetPoints { get; set; }
    public decimal? TargetAccuracy { get; set; }
    public int BonusPoints { get; set; }
    /// <summary>Optional cap on players (or teams) who can join; null means no limit.</summary>
    public int? MaxParticipants { get; set; }
    public bool IsTeamChallenge { get; set; }
    public string? ImageUrl { get; set; }
}

public class MoodLogDto
{
    public int Id { get; set; }
    public DateTime LogDate { get; set; }
    public string MoodBefore { get; set; } = string.Empty;
    public string? MoodAfter { get; set; }
    public int EnergyLevel { get; set; }
    public int FocusLevel { get; set; }
    public int StressLevel { get; set; }
    public decimal? SleepHours { get; set; }
    public int? SleepQuality { get; set; }
    public decimal? WaterIntakeLiters { get; set; }
    public bool PhysicalActivity { get; set; }
    public string? Notes { get; set; }
}

public class CreateMoodLogDto
{
    public MoodType MoodBefore { get; set; }
    public int EnergyLevel { get; set; }
    public int FocusLevel { get; set; }
    public int StressLevel { get; set; }
    public decimal? SleepHours { get; set; }
    public int? SleepQuality { get; set; }
    public decimal? WaterIntakeLiters { get; set; }
    public bool PhysicalActivity { get; set; }
    public string? Notes { get; set; }
}

public class MoodStatsDto
{
    public int TotalLogs { get; set; }
    public double AverageEnergy { get; set; }
    public double AverageFocus { get; set; }
    public double AverageStress { get; set; }
    public decimal AverageSleep { get; set; }
    public string? MostCommonMood { get; set; }
    public int PhysicalActivityDays { get; set; }
}

public class ChallengeLeaderboardEntryDto
{
    public int Rank { get; set; }
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public int EarnedPoints { get; set; }
    public int CompletedExercises { get; set; }
    public string Status { get; set; } = string.Empty;
}

/// <summary>How many tickets are in each status; drives the admin support inbox tabs.</summary>
public class SupportTicketCountsDto
{
    public int Open { get; set; }
    public int InProgress { get; set; }
    public int Resolved { get; set; }
    public int Closed { get; set; }
}

public class FeedbackCountsDto
{
    public int Total { get; set; }
    public int Unreviewed { get; set; }
}

public class FeedbackResponseDto
{
    public string Response { get; set; } = string.Empty;
}

public class ResolveTicketDto
{
    public string Resolution { get; set; } = string.Empty;
}

public class AssignTicketDto
{
    public string AssigneeUserId { get; set; } = string.Empty;
}

public class SetActiveDto
{
    public bool IsActive { get; set; }
}

/// <summary>One team's standing in a team challenge.</summary>
public class TeamChallengeStandingDto
{
    public int Rank { get; set; }
    public int TeamId { get; set; }
    public string TeamName { get; set; } = string.Empty;
    public int MemberCount { get; set; }
    /// <summary>Points the team earned in this challenge since it was entered.</summary>
    public int TotalPoints { get; set; }
    public string Status { get; set; } = string.Empty;
    public DateTime JoinedAt { get; set; }
    public DateTime? CompletedAt { get; set; }
}

/// <summary>One team's entry in a team challenge, for the team page: progress, target and place among the entered teams.</summary>
public class TeamChallengeEntryDto
{
    public int ChallengeId { get; set; }
    public string ChallengeTitle { get; set; } = string.Empty;
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public int TargetPoints { get; set; }
    public int BonusPoints { get; set; }
    /// <summary>Points the team earned in this challenge since it was entered.</summary>
    public int TotalPoints { get; set; }
    public string Status { get; set; } = string.Empty;
    public DateTime JoinedAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    /// <summary>1 + the number of (active) teams with more points in the same challenge; tied teams share a place.</summary>
    public int Rank { get; set; }
    /// <summary>Active teams entered in the same challenge.</summary>
    public int TeamCount { get; set; }
}

/// <summary>A team challenge entry of one of the caller's teams, with the caller's role in that team.</summary>
public class MyTeamChallengeDto
{
    public int ChallengeId { get; set; }
    public string ChallengeTitle { get; set; } = string.Empty;
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public int TeamId { get; set; }
    public string TeamName { get; set; } = string.Empty;
    public TeamRole MyRole { get; set; }
    public int TotalPoints { get; set; }
    public string Status { get; set; } = string.Empty;
    public DateTime JoinedAt { get; set; }
    public DateTime? CompletedAt { get; set; }
}
