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
        "Odd One Out", "N-Back Focus", "Go No-Go", "Same or Different", "Which Is Bigger", "Arrow Focus",
        "Word Link", "Emotion Match"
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

        // Every brain area has at least one game, so no brain-area page says "Games coming soon".
        var areaNames = await db.BrainAreas.ToDictionaryAsync(a => a.Id, a => a.Name);
        var trained = exercises.SelectMany(e => e.ExerciseBrainAreas).Select(l => areaNames[l.BrainAreaId]).ToHashSet();
        Assert.All(areaNames.Values, name => Assert.Contains(name, trained));
        Assert.Contains(exercises.Single(e => e.Title == "Word Link").ExerciseBrainAreas, l => l.IsPrimary && areaNames[l.BrainAreaId] == "Creativity");
        Assert.Contains(exercises.Single(e => e.Title == "Emotion Match").ExerciseBrainAreas, l => l.IsPrimary && areaNames[l.BrainAreaId] == "Emotional Intelligence");

        // Built-in quizzes: published, each question has exactly one correct answer, correct answers not always first.
        var quizzes = await db.Quizzes.Include(q => q.Questions).ThenInclude(q => q.Answers).ToListAsync();
        Assert.Equal(6, quizzes.Count);
        Assert.All(quizzes, q => Assert.True(q.IsPublished && q.IsActive && q.Questions.Count == 8));
        Assert.All(quizzes, q => Assert.Equal(q.Questions.Sum(x => x.Points), q.TotalPoints));
        Assert.All(quizzes.SelectMany(q => q.Questions), x => Assert.Single(x.Answers, a => a.IsCorrect));
        Assert.True(quizzes.SelectMany(q => q.Questions).Select(x => x.Answers.Single(a => a.IsCorrect).OrderIndex).Distinct().Count() > 1);
    }

    [Fact]
    public async Task Seed_FillsEveryBrainAreaPage_WithoutOverwritingAdminEdits()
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

        await using (var db = database.NewContext())
        {
            var areas = await db.BrainAreas
                .Include(a => a.CognitiveSkillBrainAreas)
                .Include(a => a.BrainAreaNeurotransmitters)
                .Include(a => a.BrainRegionBrainAreas)
                .ToListAsync();

            Assert.Equal(8, areas.Count);
            Assert.All(areas, a => Assert.False(string.IsNullOrWhiteSpace(a.ScientificDescription)));
            Assert.All(areas, a => Assert.NotEmpty(a.CognitiveSkillBrainAreas));
            Assert.All(areas, a => Assert.NotEmpty(a.BrainAreaNeurotransmitters));
            Assert.All(areas, a => Assert.NotEmpty(a.BrainRegionBrainAreas));
            Assert.All(areas.SelectMany(a => a.BrainAreaNeurotransmitters), l => Assert.False(string.IsNullOrWhiteSpace(l.Role)));

            // Seeding twice adds every region once.
            var regionNames = await db.BrainRegions.Select(r => r.Name).ToListAsync();
            Assert.Equal(regionNames.Count, regionNames.Distinct().Count());
            Assert.Contains("Hippocampus", regionNames);
            Assert.Equal("C8H11NO2", (await db.Neurotransmitters.SingleAsync(n => n.Name == "Dopamine")).ChemicalFormula);

            // An admin rewrites the text and keeps only one skill for Memory.
            var memory = areas.Single(a => a.Name == "Memory");
            memory.ScientificDescription = "Edited by an admin";
            db.CognitiveSkillBrainAreas.RemoveRange(memory.CognitiveSkillBrainAreas.Skip(1));
            await db.SaveChangesAsync();
        }

        await provider.SeedAsync(options);

        await using (var db = database.NewContext())
        {
            var memory = await db.BrainAreas.Include(a => a.CognitiveSkillBrainAreas).SingleAsync(a => a.Name == "Memory");
            Assert.Equal("Edited by an admin", memory.ScientificDescription);
            Assert.Single(memory.CognitiveSkillBrainAreas);
        }
    }

    [Fact]
    public async Task Seed_AddsHelpPageFaqs_OnlyWhileThereAreNone()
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

        int seededCount;
        await using (var db = database.NewContext())
        {
            var categories = await db.FaqCategories.Include(c => c.Faqs).ToListAsync();
            var faqs = categories.SelectMany(c => c.Faqs).ToList();
            seededCount = faqs.Count;

            Assert.True(seededCount >= 10);
            // Seeding twice adds every question and category once.
            Assert.Equal(faqs.Count, faqs.Select(f => f.Question).Distinct().Count());
            Assert.Equal(categories.Count, categories.Select(c => c.Name).Distinct().Count());
            Assert.All(faqs, f => Assert.True(f.IsPublished && f.Question.Length <= 500 && f.Answer.Length > 0));
            Assert.NotEmpty(categories.Single(c => c.Name == "Account").Faqs);
            Assert.NotEmpty(categories.Single(c => c.Name == "Points & rewards").Faqs);

            // An admin deletes one question and edits another.
            db.Faqs.Remove(faqs[0]);
            faqs[1].Question = "Edited by an admin";
            await db.SaveChangesAsync();
        }

        await provider.SeedAsync(options);

        await using (var db = database.NewContext())
        {
            Assert.Equal(seededCount - 1, await db.Faqs.CountAsync());
            Assert.True(await db.Faqs.AnyAsync(f => f.Question == "Edited by an admin"));
        }
    }
}
