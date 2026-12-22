using System.Globalization;
using NeuroPath.Core.Models.Domain.Challenges;

namespace NeuroPath.Core.Common;

/// <summary>
/// The individual challenge that is created automatically for every week (Monday 00:00 to Sunday 23:59:59 UTC)
/// when no admin-made one covers that week. The template rotates by ISO week number, so consecutive weeks differ.
/// </summary>
public static class WeeklyChallengeTemplates
{
    public sealed record Template(string Title, string Description, int Games, int Points, decimal? Accuracy, int BonusPoints);

    public static readonly IReadOnlyList<Template> All = new[]
    {
        new Template("Ten-Game Week",
            "Finish 10 brain games and earn 500 points before Sunday night. Any game counts, and quiz points count too.",
            Games: 10, Points: 500, Accuracy: null, BonusPoints: 150),
        new Template("Point Hunter",
            "Collect 900 points this week from at least 5 games. Harder levels and quizzes fill the bar faster.",
            Games: 5, Points: 900, Accuracy: null, BonusPoints: 200),
        new Template("Steady Trainer",
            "Little and often: finish 15 games and earn 600 points this week. Two games a day is enough.",
            Games: 15, Points: 600, Accuracy: null, BonusPoints: 200),
        new Template("Sharp Mind",
            "Finish 8 games and earn 400 points while keeping your average accuracy at 80% or higher.",
            Games: 8, Points: 400, Accuracy: 80m, BonusPoints: 200),
    };

    /// <summary>Monday 00:00 UTC of the week that contains <paramref name="utcNow"/>.</summary>
    public static DateTime WeekStart(DateTime utcNow)
    {
        var date = DateTime.SpecifyKind(utcNow.Date, DateTimeKind.Utc);
        var daysSinceMonday = ((int)date.DayOfWeek + 6) % 7;
        return date.AddDays(-daysSinceMonday);
    }

    public static Template ForWeek(DateTime weekStart) => All[ISOWeek.GetWeekOfYear(weekStart) % All.Count];

    public static WeeklyChallenge Create(DateTime utcNow)
    {
        var start = WeekStart(utcNow);
        var template = ForWeek(start);
        return new WeeklyChallenge
        {
            Title = template.Title,
            Description = template.Description,
            StartDate = start,
            EndDate = start.AddDays(7).AddSeconds(-1),
            TargetExerciseCount = template.Games,
            TargetPoints = template.Points,
            TargetAccuracy = template.Accuracy,
            BonusPoints = template.BonusPoints,
            IsActive = true,
            IsTeamChallenge = false
        };
    }
}
