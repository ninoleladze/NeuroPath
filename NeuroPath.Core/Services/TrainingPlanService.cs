using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Interfaces;
using NeuroPath.Core.Models.Domain.Training;
using NeuroPath.Core.Models.DTOs.Training;

namespace NeuroPath.Core.Services;

public class TrainingPlanService : ITrainingPlanService
{
    private readonly INeuroPathDbContext _db;

    public TrainingPlanService(INeuroPathDbContext db) => _db = db;

    /// <summary>Most games one day of a plan can hold.</summary>
    public const int MaxExercisesPerDay = 8;

    public async Task<List<TrainingPlanDto>> GetUserPlansAsync(string userId)
    {
        var plans = await _db.TrainingPlans.AsNoTracking()
            .Where(p => p.UserId == userId)
            .OrderByDescending(p => p.IsActive).ThenByDescending(p => p.StartDate)
            .Select(p => new TrainingPlanDto
            {
                Id = p.Id,
                Title = p.Title,
                Description = p.Description,
                StartDate = p.StartDate,
                EndDate = p.EndDate,
                IsActive = p.IsActive,
                CreatedAt = p.CreatedAt,
                ExerciseCount = p.Exercises.Count
            })
            .ToListAsync();
        await AttachExercisesAsync(plans);
        return plans;
    }

    public async Task<TrainingPlanDto?> GetByIdAsync(int id, string userId)
    {
        var plan = await _db.TrainingPlans.AsNoTracking()
            .Where(p => p.Id == id && p.UserId == userId)
            .Select(p => new TrainingPlanDto
            {
                Id = p.Id,
                Title = p.Title,
                Description = p.Description,
                StartDate = p.StartDate,
                EndDate = p.EndDate,
                IsActive = p.IsActive,
                CreatedAt = p.CreatedAt,
                ExerciseCount = p.Exercises.Count
            })
            .FirstOrDefaultAsync();
        if (plan != null) await AttachExercisesAsync([plan]);
        return plan;
    }

    /// <summary>Loads the games of the given plans in one query (a separate query keeps it simple for every database provider).</summary>
    private async Task AttachExercisesAsync(List<TrainingPlanDto> plans)
    {
        if (plans.Count == 0) return;
        var ids = plans.Select(p => p.Id).ToList();
        var rows = await _db.TrainingPlanExercises.AsNoTracking()
            .Where(x => ids.Contains(x.TrainingPlanId))
            .Select(x => new
            {
                x.TrainingPlanId,
                Dto = new PlanExerciseDto
                {
                    Id = x.Id,
                    ExerciseId = x.ExerciseId,
                    ExerciseTitle = x.Exercise.Title,
                    DurationMinutes = x.Exercise.DurationMinutes,
                    DayOfWeek = x.DayOfWeek,
                    OrderInDay = x.OrderInDay
                }
            })
            .ToListAsync();

        var byPlan = rows.ToLookup(r => r.TrainingPlanId, r => r.Dto);
        foreach (var plan in plans)
            plan.Exercises = byPlan[plan.Id].OrderBy(x => x.DayOfWeek).ThenBy(x => x.OrderInDay).ThenBy(x => x.Id).ToList();
    }

    public async Task<TrainingPlanDto> CreateAsync(CreateTrainingPlanDto dto, string userId)
    {
        var plan = new TrainingPlan
        {
            UserId = userId,
            Title = dto.Title,
            Description = dto.Description,
            StartDate = dto.StartDate.Date,
            EndDate = dto.EndDate.Date
        };
        _db.TrainingPlans.Add(plan);
        await _db.SaveChangesAsync();
        return (await GetByIdAsync(plan.Id, userId))!;
    }

    public async Task<TrainingPlanDto?> UpdateAsync(int id, CreateTrainingPlanDto dto, string userId)
    {
        var plan = await _db.TrainingPlans.FirstOrDefaultAsync(p => p.Id == id && p.UserId == userId);
        if (plan == null) return null;
        plan.Title = dto.Title;
        plan.Description = dto.Description;
        plan.StartDate = dto.StartDate.Date;
        plan.EndDate = dto.EndDate.Date;
        await _db.SaveChangesAsync();
        return await GetByIdAsync(id, userId);
    }

    public async Task<bool> DeleteAsync(int id, string userId)
    {
        var plan = await _db.TrainingPlans.FirstOrDefaultAsync(p => p.Id == id && p.UserId == userId);
        if (plan == null) return false;
        _db.TrainingPlans.Remove(plan);
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<bool> AddExerciseAsync(int planId, AddPlanExerciseDto dto, string userId)
    {
        if (!await _db.TrainingPlans.AnyAsync(p => p.Id == planId && p.UserId == userId))
            return false;
        if (!await _db.Exercises.AnyAsync(e => e.Id == dto.ExerciseId && e.IsActive))
            throw new NotFoundException("Exercise not found.");

        var sameDay = await _db.TrainingPlanExercises
            .Where(x => x.TrainingPlanId == planId && x.DayOfWeek == dto.DayOfWeek)
            .Select(x => x.ExerciseId)
            .ToListAsync();
        if (sameDay.Contains(dto.ExerciseId))
            throw new BusinessRuleException("This game is already planned for that day.");
        if (sameDay.Count >= MaxExercisesPerDay)
            throw new BusinessRuleException($"A day can hold at most {MaxExercisesPerDay} games.");

        _db.TrainingPlanExercises.Add(new TrainingPlanExercise
        {
            TrainingPlanId = planId,
            ExerciseId = dto.ExerciseId,
            DayOfWeek = dto.DayOfWeek,
            OrderInDay = dto.OrderInDay
        });
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<bool> RemoveExerciseAsync(int planExerciseId, string userId)
        => await _db.TrainingPlanExercises
            .Where(x => x.Id == planExerciseId && x.TrainingPlan.UserId == userId)
            .ExecuteDeleteAsync() > 0;
}
