using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using NeuroPath.Core.Models.Domain.Identity;
using NeuroPath.Data.Context;
using NeuroPath.Data.Seed;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Data;

public class DataSeederTests
{
    private static readonly string[] GameTitles =
    {
        "Number Sequence Memory", "Logic Puzzle Grid", "Mental Arithmetic Sprint",
        "Memory Match", "Color Word Clash", "Number Hunt", "Grid Recall", "Word Scramble",
        "Odd One Out", "N-Back Focus", "Go No-Go", "Same or Different", "Which Is Bigger", "Arrow Focus"
    };

    [Fact]
    public async Task Seed_AddsEveryGameExercise_AndIsIdempotent()
    {
        using var database = new SqliteFileDatabase();
        database.EnsureCreated();

        var services = new ServiceCollection();
        services.AddLogging();
        services.AddDbContext<NeuroPathDbContext>(o => o.UseSqlite(database.ConnectionString));
        services.AddIdentityCore<User>().AddRoles<Role>().AddEntityFrameworkStores<NeuroPathDbContext>();
        await using var provider = services.BuildServiceProvider();

        var options = new SeedOptions(ApplyMigrations: false, AdminEmail: null, AdminPassword: "Admin#Seed2026");
        await provider.SeedAsync(options);
        await provider.SeedAsync(options);

        await using var db = database.NewContext();
        var exercises = await db.Exercises.Include(e => e.ExerciseBrainAreas).ToListAsync();

        Assert.Equal(GameTitles.Length, exercises.Count);
        Assert.Equal(GameTitles.OrderBy(t => t), exercises.Select(e => e.Title).OrderBy(t => t));
        Assert.All(exercises, e => Assert.Contains(e.ExerciseBrainAreas, l => l.IsPrimary));
        // Every game must be completable: the client plays for at least 25% of the duration.
        Assert.All(exercises, e => Assert.InRange(e.DurationMinutes, 1, 10));

        // Built-in quizzes: published, each question has exactly one correct answer, correct answers not always first.
        var quizzes = await db.Quizzes.Include(q => q.Questions).ThenInclude(q => q.Answers).ToListAsync();
        Assert.Equal(6, quizzes.Count);
        Assert.All(quizzes, q => Assert.True(q.IsPublished && q.IsActive && q.Questions.Count == 8));
        Assert.All(quizzes, q => Assert.Equal(q.Questions.Sum(x => x.Points), q.TotalPoints));
        Assert.All(quizzes.SelectMany(q => q.Questions), x => Assert.Single(x.Answers, a => a.IsCorrect));
        Assert.True(quizzes.SelectMany(q => q.Questions).Select(x => x.Answers.Single(a => a.IsCorrect).OrderIndex).Distinct().Count() > 1);
    }
}
