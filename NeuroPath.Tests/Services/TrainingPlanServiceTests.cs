using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Models.DTOs.Training;
using NeuroPath.Core.Services;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

public class TrainingPlanServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    private TrainingPlanService Service => new(_database.Context);

    private async Task<TrainingPlanDto> AddPlanAsync(string userId)
    {
        await TestData.AddUserAsync(_database.Context, userId);
        var start = new DateTime(2027, 1, 4, 0, 0, 0, DateTimeKind.Utc);
        return await Service.CreateAsync(new CreateTrainingPlanDto { Title = "My week", StartDate = start, EndDate = start.AddDays(27) }, userId);
    }

    [Fact]
    public async Task GetById_ReturnsGamesOrderedByDayThenOrder()
    {
        var plan = await AddPlanAsync("owner");
        var first = await TestData.AddExerciseAsync(_database.Context, durationMinutes: 5);
        var second = await TestData.AddExerciseAsync(_database.Context, durationMinutes: 7);

        await Service.AddExerciseAsync(plan.Id, new AddPlanExerciseDto { ExerciseId = second.Id, DayOfWeek = 3, OrderInDay = 0 }, "owner");
        await Service.AddExerciseAsync(plan.Id, new AddPlanExerciseDto { ExerciseId = first.Id, DayOfWeek = 1, OrderInDay = 1 }, "owner");
        await Service.AddExerciseAsync(plan.Id, new AddPlanExerciseDto { ExerciseId = second.Id, DayOfWeek = 1, OrderInDay = 0 }, "owner");

        var result = await Service.GetByIdAsync(plan.Id, "owner");

        Assert.NotNull(result);
        Assert.Equal(3, result.ExerciseCount);
        Assert.Equal(new[] { (1, second.Id), (1, first.Id), (3, second.Id) }, result.Exercises.Select(x => (x.DayOfWeek, x.ExerciseId)));
        Assert.Equal(first.Title, result.Exercises[1].ExerciseTitle);
        Assert.Equal(5, result.Exercises[1].DurationMinutes);

        var list = await Service.GetUserPlansAsync("owner");
        Assert.Equal(3, Assert.Single(list).Exercises.Count);
    }

    [Fact]
    public async Task AddExercise_SameGameTwiceOnOneDay_IsRejected()
    {
        var plan = await AddPlanAsync("owner");
        var exercise = await TestData.AddExerciseAsync(_database.Context);
        await Service.AddExerciseAsync(plan.Id, new AddPlanExerciseDto { ExerciseId = exercise.Id, DayOfWeek = 2 }, "owner");

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            Service.AddExerciseAsync(plan.Id, new AddPlanExerciseDto { ExerciseId = exercise.Id, DayOfWeek = 2, OrderInDay = 1 }, "owner"));

        // The same game on another day is fine.
        Assert.True(await Service.AddExerciseAsync(plan.Id, new AddPlanExerciseDto { ExerciseId = exercise.Id, DayOfWeek = 4 }, "owner"));
    }

    [Fact]
    public async Task AddExercise_WhenTheDayIsFull_IsRejected()
    {
        var plan = await AddPlanAsync("owner");
        for (var i = 0; i < TrainingPlanService.MaxExercisesPerDay; i++)
        {
            var e = await TestData.AddExerciseAsync(_database.Context);
            await Service.AddExerciseAsync(plan.Id, new AddPlanExerciseDto { ExerciseId = e.Id, DayOfWeek = 5, OrderInDay = i }, "owner");
        }
        var extra = await TestData.AddExerciseAsync(_database.Context);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            Service.AddExerciseAsync(plan.Id, new AddPlanExerciseDto { ExerciseId = extra.Id, DayOfWeek = 5 }, "owner"));
    }

    [Fact]
    public async Task OtherUsers_CannotSeeOrChangeAPlan()
    {
        var plan = await AddPlanAsync("owner");
        await TestData.AddUserAsync(_database.Context, "stranger");
        var exercise = await TestData.AddExerciseAsync(_database.Context);
        await Service.AddExerciseAsync(plan.Id, new AddPlanExerciseDto { ExerciseId = exercise.Id, DayOfWeek = 0 }, "owner");
        var planExerciseId = (await Service.GetByIdAsync(plan.Id, "owner"))!.Exercises.Single().Id;

        Assert.Null(await Service.GetByIdAsync(plan.Id, "stranger"));
        Assert.Empty(await Service.GetUserPlansAsync("stranger"));
        Assert.False(await Service.AddExerciseAsync(plan.Id, new AddPlanExerciseDto { ExerciseId = exercise.Id, DayOfWeek = 1 }, "stranger"));
        Assert.False(await Service.RemoveExerciseAsync(planExerciseId, "stranger"));
        Assert.True(await Service.RemoveExerciseAsync(planExerciseId, "owner"));
    }
}
