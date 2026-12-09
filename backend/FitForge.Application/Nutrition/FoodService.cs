using FitForge.Domain;
using FitForge.Infrastructure;
using Microsoft.EntityFrameworkCore;
using System.Net.Http;
using System.Text.Json;

namespace FitForge.Application.Nutrition;

public class FoodService : IFoodService
{
    private readonly FitForgeDbContext _context;
    private readonly IHttpClientFactory? _httpClientFactory;

    public FoodService(FitForgeDbContext context, IHttpClientFactory? httpClientFactory = null)
    {
        _context = context;
        _httpClientFactory = httpClientFactory;
    }

    private static FoodItemDto ToDto(FoodItem f) => new()
    {
        Id = f.Id,
        Name = f.Name,
        Description = f.Description ?? string.Empty,
        CaloriesPer100g = f.CaloriesPer100g,
        CarbsPer100g = f.CarbsPer100g,
        ProteinPer100g = f.ProteinPer100g,
        FatPer100g = f.FatPer100g,
        Category = f.Category ?? string.Empty,
        Origin = f.Origin ?? string.Empty,
        IsVegetarian = f.IsVegetarian,
        IsVegan = f.IsVegan,
        ServingSizeDefault = f.ServingSizeDefault > 0 ? f.ServingSizeDefault : 100,
        Source = f.CreatedByUserId.HasValue ? "custom" : "local",
        IsExternal = false
    };

    public IEnumerable<FoodItemDto> GetAllFoods()
    {
        return _context.FoodItems
            .AsNoTracking()
            .Where(f => f.CreatedByUserId == null)
            .OrderBy(f => f.Id)
            .Select(f => ToDto(f))
            .ToList();
    }

    public FoodItemDto? GetFoodByName(string name)
    {
        return _context.FoodItems
            .AsNoTracking()
            .Where(f => f.Name == name)
            .Select(f => ToDto(f))
            .FirstOrDefault();
    }

    public IEnumerable<FoodItemDto> GetFoodsByCategory(string category)
    {
        var normalized = (category ?? string.Empty).Trim().ToLowerInvariant();
        return _context.FoodItems
            .AsNoTracking()
            .Where(f => f.CreatedByUserId == null && f.Category != null && f.Category.ToLower() == normalized)
            .Select(f => ToDto(f))
            .ToList();
    }

    public async Task<IEnumerable<FoodItemDto>> SearchFoodsAsync(
        string? query,
        string? category,
        int? userId,
        int limit = 300,
        CancellationToken cancellationToken = default)
    {
        var trimmedQ = query?.Trim() ?? string.Empty;
        var catLower = category?.Trim().ToLowerInvariant() ?? string.Empty;
        var maxResults = Math.Clamp(limit <= 0 ? 100 : limit, 1, 500);

        var itemsQuery = _context.FoodItems
            .AsNoTracking()
            .Where(f => f.CreatedByUserId == null || (userId.HasValue && f.CreatedByUserId == userId.Value));

        if (!string.IsNullOrWhiteSpace(catLower) && catLower != "all" && catLower != "recipes")
        {
            itemsQuery = itemsQuery.Where(f => f.Category != null && f.Category.ToLower() == catLower);
        }

        if (!string.IsNullOrWhiteSpace(trimmedQ))
        {
            var escaped = trimmedQ
                .Replace("\\", "\\\\")
                .Replace("%", "\\%")
                .Replace("_", "\\_");
            var pattern = $"%{escaped}%";
            itemsQuery = itemsQuery.Where(f =>
                EF.Functions.Like(f.Name, pattern, "\\") ||
                (f.Description != null && EF.Functions.Like(f.Description, pattern, "\\")) ||
                (f.Origin != null && EF.Functions.Like(f.Origin, pattern, "\\")) ||
                (f.Category != null && EF.Functions.Like(f.Category, pattern, "\\")));
        }

        var localMatches = await itemsQuery
            .OrderByDescending(f => f.CreatedByUserId.HasValue)
            .ThenBy(f => f.Id)
            .Take(maxResults)
            .Select(f => ToDto(f))
            .ToListAsync(cancellationToken);

        if (!string.IsNullOrWhiteSpace(trimmedQ) &&
            trimmedQ.Length >= 3 &&
            localMatches.Count < 8 &&
            _httpClientFactory != null)
        {
            var externalMatches = await SearchOpenFoodFactsAsync(trimmedQ, localMatches, cancellationToken);
            localMatches.AddRange(externalMatches);
        }

        return localMatches.Take(maxResults).ToList();
    }

    private async Task<List<FoodItemDto>> SearchOpenFoodFactsAsync(
        string query,
        List<FoodItemDto> existing,
        CancellationToken cancellationToken)
    {
        var results = new List<FoodItemDto>();
        var existingNames = existing.Select(x => x.Name.ToLowerInvariant()).ToHashSet();

        try
        {
            var client = _httpClientFactory!.CreateClient("OpenFoodFacts");
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(4));

            var url = $"cgi/search.pl?search_terms={Uri.EscapeDataString(query)}&search_simple=1&action=process&json=1&page_size=15";
            using var response = await client.GetAsync(url, timeoutCts.Token);
            if (!response.IsSuccessStatusCode)
                return results;

            await using var stream = await response.Content.ReadAsStreamAsync(timeoutCts.Token);
            using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: timeoutCts.Token);

            if (!doc.RootElement.TryGetProperty("products", out var products) ||
                products.ValueKind != JsonValueKind.Array)
            {
                return results;
            }

            int idx = 1;
            foreach (var prod in products.EnumerateArray())
            {
                var name = prod.TryGetProperty("product_name", out var nameEl)
                    ? nameEl.GetString()?.Trim()
                    : null;

                if (string.IsNullOrWhiteSpace(name) || name.Length < 2)
                    continue;

                if (existingNames.Contains(name.ToLowerInvariant()))
                    continue;

                if (!prod.TryGetProperty("nutriments", out var nutriments) ||
                    nutriments.ValueKind != JsonValueKind.Object)
                {
                    continue;
                }

                var kcal = ReadNutriment(nutriments, "energy-kcal_100g");
                var protein = ReadNutriment(nutriments, "proteins_100g");
                var carbs = ReadNutriment(nutriments, "carbohydrates_100g");
                var fat = ReadNutriment(nutriments, "fat_100g");

                if (kcal <= 0 && protein <= 0 && carbs <= 0 && fat <= 0)
                    continue;

                var brand = prod.TryGetProperty("brands", out var brandEl)
                    ? brandEl.GetString()?.Split(',')[0]?.Trim()
                    : null;

                existingNames.Add(name.ToLowerInvariant());
                results.Add(new FoodItemDto
                {
                    Id = -(idx++),
                    Name = string.IsNullOrWhiteSpace(brand) ? name : $"{name} ({brand})",
                    Description = "Open Food Facts live match",
                    CaloriesPer100g = (int)Math.Round(Math.Clamp(kcal, 0, 1200)),
                    ProteinPer100g = (int)Math.Round(Math.Clamp(protein, 0, 100)),
                    CarbsPer100g = (int)Math.Round(Math.Clamp(carbs, 0, 100)),
                    FatPer100g = (int)Math.Round(Math.Clamp(fat, 0, 100)),
                    Category = "openfoodfacts",
                    Origin = "international",
                    IsVegetarian = true,
                    IsVegan = false,
                    ServingSizeDefault = 100,
                    Source = "openfoodfacts",
                    IsExternal = true
                });

                if (results.Count >= 10)
                    break;
            }
        }
        catch
        {
            // Offline or timeout fallback: return local SQLite matches only.
        }

        return results;
    }

    private static double ReadNutriment(JsonElement nutriments, string key)
    {
        if (!nutriments.TryGetProperty(key, out var val))
            return 0;
        if (val.ValueKind == JsonValueKind.Number && val.TryGetDouble(out var d))
            return d;
        if (val.ValueKind == JsonValueKind.String && double.TryParse(val.GetString(), out var parsed))
            return parsed;
        return 0;
    }

    public async Task<FoodItemDto> CreateCustomFoodAsync(int userId, CreateCustomFoodRequest request)
    {
        if (userId <= 0)
            throw new UnauthorizedAccessException("User must be authenticated.");

        var item = new FoodItem
        {
            Name = request.Name.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description)
                ? "Custom user food / ingredient"
                : request.Description.Trim(),
            CaloriesPer100g = request.CaloriesPer100g,
            ProteinPer100g = request.ProteinPer100g,
            CarbsPer100g = request.CarbsPer100g,
            FatPer100g = request.FatPer100g,
            Category = request.Category.Trim().ToLowerInvariant(),
            Origin = "custom",
            IsVegetarian = request.IsVegetarian,
            IsVegan = request.IsVegan,
            ServingSizeDefault = request.ServingSizeDefault > 0 ? request.ServingSizeDefault : 100,
            CreatedByUserId = userId
        };

        _context.FoodItems.Add(item);
        await _context.SaveChangesAsync();

        return ToDto(item);
    }
}
