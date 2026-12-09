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
        "Memory Match", "Color Word Clash", "Number Hunt", "Grid Recall", "Word Scramble"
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
    }
}
