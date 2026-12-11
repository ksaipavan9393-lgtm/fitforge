namespace FitForge.Application.Nutrition;

public interface INutritionService : IFoodService
{
    Task<DailyFoodLogsResponse> GetFoodLogsAsync(DateOnly? date = null);
    Task<FoodLogEntryDto> LogFoodAsync(CreateFoodLogRequest request);
    Task<bool> DeleteFoodLogAsync(int id);
    Task<DailyWaterResponse> GetWaterAsync(DateOnly? date = null);
    Task<DailyWaterResponse> LogWaterAsync(LogWaterRequest request);
    Task<IEnumerable<RecipeDto>> GetRecipesAsync();
    Task<RecipeDto> CreateRecipeAsync(CreateRecipeRequest request);
    Task<bool> DeleteRecipeAsync(int id);
    Task<ScanMealPhotoResponse> ScanMealPhotoAsync(ScanMealPhotoRequest request, CancellationToken cancellationToken = default);
}
