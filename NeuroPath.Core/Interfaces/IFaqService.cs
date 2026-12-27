using NeuroPath.Core.Models.DTOs.Admin;

namespace NeuroPath.Core.Interfaces;

public interface IFaqService
{
    Task<List<FaqCategoryDto>> GetAllWithFaqsAsync();
    Task<List<FaqCategoryDto>> GetCategoriesAsync();
    /// <summary>Every category with every question, hidden ones included (admin editor).</summary>
    Task<List<FaqCategoryDto>> GetAdminListAsync();
    Task<FaqDto> CreateFaqAsync(CreateFaqDto dto);
    Task<FaqDto?> UpdateFaqAsync(int id, CreateFaqDto dto);
    Task<bool> DeleteFaqAsync(int id);
    Task<FaqCategoryDto> CreateCategoryAsync(SaveFaqCategoryDto dto);
    Task<FaqCategoryDto?> UpdateCategoryAsync(int id, SaveFaqCategoryDto dto);
}
