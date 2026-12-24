using Microsoft.EntityFrameworkCore;
using NeuroPath.Core.Exceptions;
using NeuroPath.Core.Models.DTOs.Admin;
using NeuroPath.Core.Services;
using NeuroPath.Tests.Infrastructure;

namespace NeuroPath.Tests.Services;

/// <summary>Admin FAQ editor: hidden questions, moving between categories, category names and the public cache.</summary>
public class FaqServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    private FaqService Service() => new(_database.Context, _database.Cache);

    private static CreateFaqDto Question(int categoryId, string question, bool published = true, int order = 0) => new()
    {
        FaqCategoryId = categoryId,
        Question = question,
        Answer = "Here is the answer.",
        DisplayOrder = order,
        IsPublished = published
    };

    [Fact]
    public async Task HiddenQuestion_IsInAdminList_ButNotOnPublicPage()
    {
        var general = await Service().CreateCategoryAsync(new SaveFaqCategoryDto { Name = "General" });
        await Service().CreateFaqAsync(Question(general.Id, "Visible?"));
        await Service().CreateFaqAsync(Question(general.Id, "Draft?", published: false));

        var publicList = await Service().GetAllWithFaqsAsync();
        var adminList = await Service().GetAdminListAsync();

        Assert.Equal(new[] { "Visible?" }, publicList.Single().Faqs.Select(f => f.Question));
        var admin = adminList.Single().Faqs;
        Assert.Equal(2, admin.Count);
        Assert.False(admin.Single(f => f.Question == "Draft?").IsPublished);
    }

    [Fact]
    public async Task Update_MovesQuestion_ChangesVisibility_AndRefreshesCachedPublicList()
    {
        var general = await Service().CreateCategoryAsync(new SaveFaqCategoryDto { Name = "General", DisplayOrder = 1 });
        var account = await Service().CreateCategoryAsync(new SaveFaqCategoryDto { Name = "Account", DisplayOrder = 2 });
        var faq = await Service().CreateFaqAsync(Question(general.Id, "How do I reset my password?"));
        _ = await Service().GetAllWithFaqsAsync(); // fills the cache

        var updated = await Service().UpdateFaqAsync(faq.Id, Question(account.Id, "  How do I change my password?  "));

        Assert.NotNull(updated);
        Assert.Equal(account.Id, updated!.FaqCategoryId);
        Assert.Equal("How do I change my password?", updated.Question);
        var publicList = await Service().GetAllWithFaqsAsync();
        Assert.Empty(publicList.Single(c => c.Id == general.Id).Faqs);
        Assert.Equal("How do I change my password?", publicList.Single(c => c.Id == account.Id).Faqs.Single().Question);

        await Service().UpdateFaqAsync(faq.Id, Question(account.Id, "How do I change my password?", published: false));
        Assert.All(await Service().GetAllWithFaqsAsync(), c => Assert.Empty(c.Faqs));
    }

    [Fact]
    public async Task Update_ToMissingCategory_IsRejected_AndNothingChanges()
    {
        var general = await Service().CreateCategoryAsync(new SaveFaqCategoryDto { Name = "General" });
        var faq = await Service().CreateFaqAsync(Question(general.Id, "Question"));

        await Assert.ThrowsAsync<BusinessRuleException>(() => Service().UpdateFaqAsync(faq.Id, Question(999, "Question")));

        await using var check = _database.NewContext();
        Assert.Equal(general.Id, (await check.Faqs.SingleAsync()).FaqCategoryId);
    }

    [Fact]
    public async Task Categories_RequireUniqueNames_IgnoringCase()
    {
        var general = await Service().CreateCategoryAsync(new SaveFaqCategoryDto { Name = "General" });
        var billing = await Service().CreateCategoryAsync(new SaveFaqCategoryDto { Name = "Billing", DisplayOrder = 3 });

        await Assert.ThrowsAsync<BusinessRuleException>(() => Service().CreateCategoryAsync(new SaveFaqCategoryDto { Name = "general" }));
        await Assert.ThrowsAsync<BusinessRuleException>(() => Service().UpdateCategoryAsync(billing.Id, new SaveFaqCategoryDto { Name = "GENERAL" }));

        // A category may keep its own name (any case).
        Assert.Equal("general", (await Service().UpdateCategoryAsync(general.Id, new SaveFaqCategoryDto { Name = "general" }))!.Name);

        var renamed = await Service().UpdateCategoryAsync(general.Id, new SaveFaqCategoryDto { Name = "General questions", DisplayOrder = 5 });
        Assert.Equal("General questions", renamed!.Name);
        Assert.Equal(5, renamed.DisplayOrder);
        Assert.Null(await Service().UpdateCategoryAsync(12345, new SaveFaqCategoryDto { Name = "Nope" }));
    }
}
