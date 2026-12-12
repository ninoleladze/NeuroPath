using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Enums;
using NeuroPath.Core.Models.DTOs.Admin;
using NeuroPath.Core.Services;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

public class MoodLogServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    private MoodLogService CreateService() => new(_database.Context);

    private static CreateMoodLogDto Entry(MoodType mood, int energy = 5, int focus = 5, int stress = 5,
        decimal? sleep = null, decimal? water = null, bool active = false, string? notes = null) => new()
    {
        MoodBefore = mood,
        EnergyLevel = energy,
        FocusLevel = focus,
        StressLevel = stress,
        SleepHours = sleep,
        WaterIntakeLiters = water,
        PhysicalActivity = active,
        Notes = notes
    };

    [Fact]
    public async Task Create_ReturnsEveryFieldTheUserEntered()
    {
        await TestData.AddUserAsync(_database.Context, "player");

        var dto = await CreateService().CreateAsync(
            Entry(MoodType.Good, energy: 7, focus: 6, stress: 3, sleep: 7.5m, water: 2.25m, active: true, notes: "Slept well"),
            "player");

        Assert.True(dto.Id > 0);
        Assert.Equal("Good", dto.MoodBefore);
        Assert.Equal(7, dto.EnergyLevel);
        Assert.Equal(6, dto.FocusLevel);
        Assert.Equal(3, dto.StressLevel);
        Assert.Equal(7.5m, dto.SleepHours);
        Assert.Equal(2.25m, dto.WaterIntakeLiters);
        Assert.True(dto.PhysicalActivity);
        Assert.Equal("Slept well", dto.Notes);
    }

    [Fact]
    public async Task GetUserLogs_ReturnsOnlyOwnEntries_NewestFirst()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddUserAsync(_database.Context, "other");
        var service = CreateService();

        var first = await service.CreateAsync(Entry(MoodType.Low), "player");
        await service.CreateAsync(Entry(MoodType.Excellent), "other");
        var second = await service.CreateAsync(Entry(MoodType.Good), "player");

        // Make the order explicit instead of relying on the clock between two inserts.
        await using (var db = _database.NewContext())
        {
            var older = await db.MoodLogs.SingleAsync(m => m.Id == first.Id);
            older.LogDate = DateTime.UtcNow.AddDays(-2);
            await db.SaveChangesAsync();
        }

        var logs = await service.GetUserLogsAsync("player");

        Assert.Equal(new[] { second.Id, first.Id }, logs.Select(l => l.Id).ToArray());
    }

    [Fact]
    public async Task Delete_OnlyRemovesOwnEntry()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        await TestData.AddUserAsync(_database.Context, "other");
        var service = CreateService();
        var log = await service.CreateAsync(Entry(MoodType.Neutral), "player");

        Assert.False(await service.DeleteAsync(log.Id, "other"));
        Assert.True(await service.DeleteAsync(log.Id, "player"));
        Assert.False(await service.DeleteAsync(log.Id, "player"));

        await using var check = _database.NewContext();
        Assert.False(await check.MoodLogs.AnyAsync());
    }

    [Fact]
    public async Task Stats_AverageTheLast30Days()
    {
        await TestData.AddUserAsync(_database.Context, "player");
        var service = CreateService();
        await service.CreateAsync(Entry(MoodType.Good, energy: 8, focus: 6, stress: 2, sleep: 8m, active: true), "player");
        await service.CreateAsync(Entry(MoodType.Good, energy: 6, focus: 4, stress: 4, sleep: 6m), "player");
        await service.CreateAsync(Entry(MoodType.Low, energy: 4, focus: 5, stress: 6), "player");
        var old = await service.CreateAsync(Entry(MoodType.VeryLow, energy: 1, focus: 1, stress: 10, sleep: 3m, active: true), "player");

        await using (var db = _database.NewContext())
        {
            var entry = await db.MoodLogs.SingleAsync(m => m.Id == old.Id);
            entry.LogDate = DateTime.UtcNow.AddDays(-45);
            await db.SaveChangesAsync();
        }

        var stats = await service.GetStatsAsync("player");

        Assert.Equal(3, stats.TotalLogs);
        Assert.Equal(6.0, stats.AverageEnergy);
        Assert.Equal(5.0, stats.AverageFocus);
        Assert.Equal(4.0, stats.AverageStress);
        Assert.Equal(7m, stats.AverageSleep);
        Assert.Equal("Good", stats.MostCommonMood);
        Assert.Equal(1, stats.PhysicalActivityDays);
    }

    [Fact]
    public async Task Stats_WithoutEntries_AreEmpty()
    {
        await TestData.AddUserAsync(_database.Context, "player");

        var stats = await CreateService().GetStatsAsync("player");

        Assert.Equal(0, stats.TotalLogs);
        Assert.Null(stats.MostCommonMood);
    }
}
