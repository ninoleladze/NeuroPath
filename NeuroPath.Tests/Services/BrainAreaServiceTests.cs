using NeuroPath.Core.Models.Domain.BrainScience;
using NeuroPath.Core.Models.Domain.Exercises;
using NeuroPath.Core.Services;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

public class BrainAreaServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    private BrainAreaService CreateBrainAreaService() => new(_database.Context, _database.Cache);

    private ExerciseService CreateExerciseService() => new(_database.Context, _database.Cache);

    private async Task<BrainArea> AddAreaAsync(string name, int order)
    {
        var area = new BrainArea { Name = name, Description = $"{name} area", DisplayOrder = order };
        _database.Context.BrainAreas.Add(area);
        await _database.Context.SaveChangesAsync();
        return area;
    }

    private async Task<Exercise> AddExerciseAsync(string title, params (BrainArea Area, int Impact, bool Primary)[] links)
    {
        var exercise = await TestData.AddExerciseAsync(_database.Context);
        exercise.Title = title;
        foreach (var (area, impact, primary) in links)
            exercise.ExerciseBrainAreas.Add(new ExerciseBrainArea { BrainAreaId = area.Id, ImpactLevel = impact, IsPrimary = primary });
        await _database.Context.SaveChangesAsync();
        return exercise;
    }

    [Fact]
    public async Task GetExercises_ByBrainArea_ReturnsOnlyActiveLinkedExercises_PrimaryFirst()
    {
        var memory = await AddAreaAsync("Memory", 1);
        var attention = await AddAreaAsync("Attention", 2);
        await AddExerciseAsync("A supporting", (memory, 3, false), (attention, 5, true));
        await AddExerciseAsync("B primary", (memory, 5, true));
        await AddExerciseAsync("C attention only", (attention, 5, true));
        var inactive = await AddExerciseAsync("D inactive", (memory, 5, true));
        inactive.IsActive = false;
        await _database.Context.SaveChangesAsync();

        var result = await CreateExerciseService().GetAllAsync(1, 20, memory.Id);

        Assert.Equal(new[] { "B primary", "A supporting" }, result.Select(e => e.Title));
        // The list now carries the brain areas, primary area first.
        var supporting = result.Single(e => e.Title == "A supporting");
        Assert.Equal(new[] { "Attention", "Memory" }, supporting.BrainAreas.Select(b => b.BrainAreaName));
        Assert.True(supporting.BrainAreas[0].IsPrimary);

        var all = await CreateExerciseService().GetAllAsync(1, 20);
        Assert.Equal(3, all.Count);
    }

    [Fact]
    public async Task GetAll_CountsActiveExercises_AndRefreshesAfterAnExerciseIsDeleted()
    {
        var memory = await AddAreaAsync("Memory", 1);
        var creativity = await AddAreaAsync("Creativity", 2);
        await AddExerciseAsync("Keep", (memory, 5, true));
        var removed = await AddExerciseAsync("Remove", (memory, 4, true));

        var before = await CreateBrainAreaService().GetAllAsync();
        Assert.Equal(2, before.Single(a => a.Id == memory.Id).ExerciseCount);
        Assert.Equal(0, before.Single(a => a.Id == creativity.Id).ExerciseCount);

        Assert.True(await CreateExerciseService().DeleteAsync(removed.Id, "admin", isAdmin: true));

        var after = await CreateBrainAreaService().GetAllAsync();
        Assert.Equal(1, after.Single(a => a.Id == memory.Id).ExerciseCount);
    }

    [Fact]
    public async Task GetById_ReturnsRegionsSkillsAndNeurotransmitterRoles_StrongestFirst()
    {
        var memory = await AddAreaAsync("Memory", 1);
        memory.ScientificDescription = "How memory works";
        var skillLow = new CognitiveSkill { Name = "Pattern Recognition", Description = "x" };
        var skillHigh = new CognitiveSkill { Name = "Working Memory", Description = "x" };
        var hippocampus = new BrainRegion { Name = "Hippocampus", LatinName = "Hippocampus", Description = "x", Functions = "New memories" };
        var cortex = new BrainRegion { Name = "Prefrontal Cortex", Description = "x", Functions = "Planning" };
        var acetylcholine = new Neurotransmitter { Name = "Acetylcholine", Description = "x", Function = "Learning" };
        memory.CognitiveSkillBrainAreas.Add(new CognitiveSkillBrainArea { CognitiveSkill = skillLow, Contribution = 2 });
        memory.CognitiveSkillBrainAreas.Add(new CognitiveSkillBrainArea { CognitiveSkill = skillHigh, Contribution = 5 });
        memory.BrainRegionBrainAreas.Add(new BrainRegionBrainArea { BrainRegion = cortex, ConnectionStrength = 4 });
        memory.BrainRegionBrainAreas.Add(new BrainRegionBrainArea { BrainRegion = hippocampus, ConnectionStrength = 5 });
        memory.BrainAreaNeurotransmitters.Add(new BrainAreaNeurotransmitter { Neurotransmitter = acetylcholine, Role = "Encodes new memories" });
        await _database.Context.SaveChangesAsync();
        await AddExerciseAsync("Memory Match", (memory, 5, true));

        var detail = await CreateBrainAreaService().GetByIdAsync(memory.Id);

        Assert.NotNull(detail);
        Assert.Equal("How memory works", detail.ScientificDescription);
        Assert.Equal(1, detail.ExerciseCount);
        Assert.Equal(new[] { "Working Memory", "Pattern Recognition" }, detail.CognitiveSkills.Select(s => s.Name));
        Assert.Equal(new[] { "Hippocampus", "Prefrontal Cortex" }, detail.Regions.Select(r => r.Name));
        Assert.Equal(5, detail.Regions[0].ConnectionStrength);
        Assert.Equal("Encodes new memories", Assert.Single(detail.Neurotransmitters).Role);
    }
}
