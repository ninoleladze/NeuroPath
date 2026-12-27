using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Interfaces;
using NeuroPath.Core.Models.Domain.Admin;
using NeuroPath.Core.Models.DTOs.Admin;

namespace NeuroPath.Core.Services;

public class FaqService : IFaqService
{
    private readonly INeuroPathDbContext _db;
    private readonly ICacheService _cache;
    private const string PublicListKey = "faqs-all";

    public FaqService(INeuroPathDbContext db, ICacheService cache)
    {
        _db = db;
        _cache = cache;
    }

    public async Task<List<FaqCategoryDto>> GetAllWithFaqsAsync()
    {
        const string key = PublicListKey;
        if (_cache.TryGet<List<FaqCategoryDto>>(key, out var cached) && cached != null) return cached;
        var list = await _db.FaqCategories.Include(c => c.Faqs)
            .OrderBy(c => c.DisplayOrder)
            .Select(c => new FaqCategoryDto
            {
                Id = c.Id, Name = c.Name, DisplayOrder = c.DisplayOrder,
                Faqs = c.Faqs.Where(f => f.IsPublished).OrderBy(f => f.DisplayOrder).Select(f => new FaqDto { Id = f.Id, FaqCategoryId = f.FaqCategoryId, Question = f.Question, Answer = f.Answer, DisplayOrder = f.DisplayOrder, ViewCount = f.ViewCount }).ToList()
            }).ToListAsync();
        _cache.Set(key, list, TimeSpan.FromMinutes(30));
        return list;
    }

    public async Task<List<FaqCategoryDto>> GetCategoriesAsync()
        => await _db.FaqCategories.OrderBy(c => c.DisplayOrder)
            .Select(c => new FaqCategoryDto { Id = c.Id, Name = c.Name, DisplayOrder = c.DisplayOrder })
            .ToListAsync();

    public async Task<List<FaqCategoryDto>> GetAdminListAsync()
        => await _db.FaqCategories
            .OrderBy(c => c.DisplayOrder).ThenBy(c => c.Id)
            .Select(c => new FaqCategoryDto
            {
                Id = c.Id, Name = c.Name, DisplayOrder = c.DisplayOrder,
                Faqs = c.Faqs.OrderBy(f => f.DisplayOrder).ThenBy(f => f.Id).Select(f => new FaqDto
                {
                    Id = f.Id, FaqCategoryId = f.FaqCategoryId, Question = f.Question, Answer = f.Answer,
                    DisplayOrder = f.DisplayOrder, ViewCount = f.ViewCount, IsPublished = f.IsPublished
                }).ToList()
            }).ToListAsync();

    public async Task<FaqDto> CreateFaqAsync(CreateFaqDto dto)
    {
        await EnsureCategoryExistsAsync(dto.FaqCategoryId);
        var f = new Faq
        {
            FaqCategoryId = dto.FaqCategoryId, Question = dto.Question.Trim(), Answer = dto.Answer.Trim(),
            DisplayOrder = dto.DisplayOrder, IsPublished = dto.IsPublished
        };
        _db.Faqs.Add(f);
        await _db.SaveChangesAsync();
        InvalidatePublicList();
        return ToDto(f);
    }

    public async Task<FaqDto?> UpdateFaqAsync(int id, CreateFaqDto dto)
    {
        var f = await _db.Faqs.FindAsync(id);
        if (f == null) return null;
        if (f.FaqCategoryId != dto.FaqCategoryId) await EnsureCategoryExistsAsync(dto.FaqCategoryId);
        f.FaqCategoryId = dto.FaqCategoryId;
        f.Question = dto.Question.Trim();
        f.Answer = dto.Answer.Trim();
        f.DisplayOrder = dto.DisplayOrder;
        f.IsPublished = dto.IsPublished;
        await _db.SaveChangesAsync();
        InvalidatePublicList();
        return ToDto(f);
    }

    public async Task<bool> DeleteFaqAsync(int id)
    {
        var f = await _db.Faqs.FindAsync(id);
        if (f == null) return false;
        _db.Faqs.Remove(f);
        await _db.SaveChangesAsync();
        InvalidatePublicList();
        return true;
    }

    public async Task<FaqCategoryDto> CreateCategoryAsync(SaveFaqCategoryDto dto)
    {
        var name = dto.Name.Trim();
        await EnsureCategoryNameFreeAsync(name, null);
        var c = new FaqCategory { Name = name, DisplayOrder = dto.DisplayOrder };
        _db.FaqCategories.Add(c);
        await _db.SaveChangesAsync();
        InvalidatePublicList();
        return new FaqCategoryDto { Id = c.Id, Name = c.Name, DisplayOrder = c.DisplayOrder };
    }

    public async Task<FaqCategoryDto?> UpdateCategoryAsync(int id, SaveFaqCategoryDto dto)
    {
        var c = await _db.FaqCategories.FindAsync(id);
        if (c == null) return null;
        var name = dto.Name.Trim();
        await EnsureCategoryNameFreeAsync(name, id);
        c.Name = name;
        c.DisplayOrder = dto.DisplayOrder;
        await _db.SaveChangesAsync();
        InvalidatePublicList();
        return new FaqCategoryDto { Id = c.Id, Name = c.Name, DisplayOrder = c.DisplayOrder };
    }

    private async Task EnsureCategoryExistsAsync(int categoryId)
    {
        if (!await _db.FaqCategories.AnyAsync(c => c.Id == categoryId))
            throw new BusinessRuleException($"FAQ category {categoryId} does not exist.");
    }

    private async Task EnsureCategoryNameFreeAsync(string name, int? exceptId)
    {
        var lower = name.ToLower();
        if (await _db.FaqCategories.AnyAsync(c => c.Id != exceptId && c.Name.ToLower() == lower))
            throw new BusinessRuleException($"A FAQ category named \"{name}\" already exists.");
    }

    private void InvalidatePublicList() => _cache.Remove(PublicListKey);

    private static FaqDto ToDto(Faq f) => new()
    {
        Id = f.Id, FaqCategoryId = f.FaqCategoryId, Question = f.Question, Answer = f.Answer,
        DisplayOrder = f.DisplayOrder, ViewCount = f.ViewCount, IsPublished = f.IsPublished
    };
}
