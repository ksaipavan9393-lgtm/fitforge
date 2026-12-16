using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace FitForge.Application.Nutrition;

public interface IFoodService
{
    IEnumerable<FoodItemDto> GetAllFoods();
    FoodItemDto? GetFoodByName(string name, int? userId = null);
    IEnumerable<FoodItemDto> GetFoodsByCategory(string category);
    Task<IEnumerable<FoodItemDto>> SearchFoodsAsync(
        string? query,
        string? category,
        int? userId,
        int limit = 300,
        CancellationToken cancellationToken = default);
    Task<FoodItemDto> CreateCustomFoodAsync(int userId, CreateCustomFoodRequest request);
    Task<FoodItemDto?> LookupBarcodeAsync(string barcode, int? userId = null, CancellationToken cancellationToken = default);
}
