using System.Net.Http;
using System.Text.Json;
using System.Text.RegularExpressions;
using FitForge.Domain;
using FitForge.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace FitForge.Application.Nutrition;

public class FoodService : IFoodService
{
    private readonly FitForgeDbContext _context;
    private readonly IHttpClientFactory? _httpClientFactory;
    private readonly IMemoryCache? _memoryCache;

    public FoodService(
        FitForgeDbContext context,
        IHttpClientFactory? httpClientFactory = null,
        IMemoryCache? memoryCache = null)
    {
        _context = context;
        _httpClientFactory = httpClientFactory;
        _memoryCache = memoryCache;
    }

    private static FoodItemDto ToDto(FoodItem f) => ToDto(f, false, null);

    private static string EscapeLike(string value) =>
        value.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");

    private static FoodItemDto ToDto(FoodItem f, bool cached, string? brand)
    {
        var serving = f.ServingSizeDefault > 0 ? f.ServingSizeDefault : 100;
        var scale = serving / 100.0;
        return new FoodItemDto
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
            ServingSizeDefault = serving,
            Barcode = f.Barcode,
            Brand = brand ?? (!string.IsNullOrWhiteSpace(f.Origin) && f.Origin != "india" && f.Origin != "international" && f.Origin != "custom" ? f.Origin : null),
            Cached = cached,
            CaloriesPerServing = (int)Math.Round(f.CaloriesPer100g * scale),
            ProteinPerServing = (int)Math.Round(f.ProteinPer100g * scale),
            CarbsPerServing = (int)Math.Round(f.CarbsPer100g * scale),
            FatPerServing = (int)Math.Round(f.FatPer100g * scale),
            Source = !string.IsNullOrWhiteSpace(f.Barcode) && f.Origin != "custom"
                ? "openfoodfacts"
                : (f.CreatedByUserId.HasValue ? "custom" : "local"),
            IsExternal = false
        };
    }

    public IEnumerable<FoodItemDto> GetAllFoods()
    {
        return _context.FoodItems
            .AsNoTracking()
            .Where(f => f.CreatedByUserId == null)
            .OrderBy(f => f.Id)
            .Select(f => ToDto(f))
            .ToList();
    }

    public FoodItemDto? GetFoodByName(string name, int? userId = null)
    {
        return _context.FoodItems
            .AsNoTracking()
            .Where(f => f.Name == name &&
                        (f.CreatedByUserId == null || (userId.HasValue && f.CreatedByUserId == userId.Value)))
            .OrderByDescending(f => f.CreatedByUserId.HasValue)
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
            var rawTokens = trimmedQ
                .ToLowerInvariant()
                .Split(new[] { ' ', '\t', '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);

            foreach (var rawToken in rawTokens)
            {
                var candidates = rawToken switch
                {
                    "chick" or "chkn" => new[] { "chicken", "chick" },
                    "egg" or "eggs" => new[] { "eggs", "egg" },
                    "veg" => new[] { "vegetable", "veg" },
                    _ => new[] { rawToken }
                };

                var p0 = $"%{EscapeLike(candidates[0])}%";
                if (candidates.Length > 1)
                {
                    var p1 = $"%{EscapeLike(candidates[1])}%";
                    itemsQuery = itemsQuery.Where(f =>
                        EF.Functions.Like(f.Name, p0, "\\") ||
                        (f.Description != null && EF.Functions.Like(f.Description, p0, "\\")) ||
                        (f.Origin != null && EF.Functions.Like(f.Origin, p0, "\\")) ||
                        (f.Category != null && EF.Functions.Like(f.Category, p0, "\\")) ||
                        EF.Functions.Like(f.Name, p1, "\\") ||
                        (f.Description != null && EF.Functions.Like(f.Description, p1, "\\")) ||
                        (f.Origin != null && EF.Functions.Like(f.Origin, p1, "\\")) ||
                        (f.Category != null && EF.Functions.Like(f.Category, p1, "\\")));
                }
                else
                {
                    itemsQuery = itemsQuery.Where(f =>
                        EF.Functions.Like(f.Name, p0, "\\") ||
                        (f.Description != null && EF.Functions.Like(f.Description, p0, "\\")) ||
                        (f.Origin != null && EF.Functions.Like(f.Origin, p0, "\\")) ||
                        (f.Category != null && EF.Functions.Like(f.Category, p0, "\\")));
                }
            }
        }

        var localMatches = await itemsQuery
            .OrderByDescending(f => f.CreatedByUserId.HasValue)
            .ThenBy(f => f.Id)
            .Take(maxResults)
            .Select(f => ToDto(f))
            .ToListAsync(cancellationToken);

        if (!string.IsNullOrWhiteSpace(trimmedQ) &&
            trimmedQ.Length >= 3 &&
            trimmedQ.Length <= 80 &&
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
        var existingNames = existing.Select(x => x.Name.ToLowerInvariant()).ToHashSet();
        var cacheKey = $"off_search:{query.Trim().ToLowerInvariant()}";

        if (_memoryCache != null &&
            _memoryCache.TryGetValue(cacheKey, out List<FoodItemDto>? cachedItems) &&
            cachedItems != null)
        {
            return cachedItems
                .Where(item =>
                {
                    var baseName = item.Name.Split(" (", 2)[0].ToLowerInvariant();
                    return !existingNames.Contains(item.Name.ToLowerInvariant()) &&
                           !existingNames.Contains(baseName);
                })
                .Take(10)
                .ToList();
        }

        var fetchedItems = new List<FoodItemDto>();
        var cacheTtl = TimeSpan.FromMinutes(8);

        try
        {
            var client = _httpClientFactory!.CreateClient("OpenFoodFacts");
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(4));

            var url = $"cgi/search.pl?search_terms={Uri.EscapeDataString(query)}&search_simple=1&action=process&json=1&page_size=15";
            using var response = await client.GetAsync(url, timeoutCts.Token);
            if (response.IsSuccessStatusCode)
            {
                await using var stream = await response.Content.ReadAsStreamAsync(timeoutCts.Token);
                using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: timeoutCts.Token);

                if (doc.RootElement.TryGetProperty("products", out var products) &&
                    products.ValueKind == JsonValueKind.Array)
                {
                    var seenNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                    int idx = 1;
                    foreach (var prod in products.EnumerateArray())
                    {
                        var name = prod.TryGetProperty("product_name", out var nameEl)
                            ? nameEl.GetString()?.Trim()
                            : null;

                        if (string.IsNullOrWhiteSpace(name) || name.Length < 2)
                            continue;

                        if (!seenNames.Add(name))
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

                        fetchedItems.Add(new FoodItemDto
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

                        if (fetchedItems.Count >= 15)
                            break;
                    }
                }
            }
        }
        catch
        {
            // Offline or timeout fallback: cache negative result briefly to avoid repeated outbound spikes.
            cacheTtl = TimeSpan.FromMinutes(5);
        }

        _memoryCache?.Set(cacheKey, fetchedItems, new MemoryCacheEntryOptions
        {
            AbsoluteExpirationRelativeToNow = cacheTtl,
            Size = 1
        });

        return fetchedItems
            .Where(item =>
            {
                var baseName = item.Name.Split(" (", 2)[0].ToLowerInvariant();
                return !existingNames.Contains(item.Name.ToLowerInvariant()) &&
                       !existingNames.Contains(baseName);
            })
            .Take(10)
            .ToList();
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
            Barcode = string.IsNullOrWhiteSpace(request.Barcode) ? null : request.Barcode.Trim(),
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

    public async Task<FoodItemDto?> LookupBarcodeAsync(string barcode, int? userId = null, CancellationToken cancellationToken = default)
    {
        var normalized = (barcode ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(normalized))
            return null;

        var cached = await _context.FoodItems
            .AsNoTracking()
            .Where(f => f.Barcode == normalized &&
                        (f.CreatedByUserId == null || (userId.HasValue && f.CreatedByUserId == userId.Value)))
            .OrderByDescending(f => f.CreatedByUserId.HasValue)
            .FirstOrDefaultAsync(cancellationToken);

        if (cached != null)
            return ToDto(cached, true, null);

        if (_httpClientFactory == null)
            return null;

        try
        {
            var client = _httpClientFactory.CreateClient("OpenFoodFacts");
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(6));

            var url = $"api/v2/product/{Uri.EscapeDataString(normalized)}.json";
            using var response = await client.GetAsync(url, timeoutCts.Token);
            if (!response.IsSuccessStatusCode)
                return null;

            await using var stream = await response.Content.ReadAsStreamAsync(timeoutCts.Token);
            using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: timeoutCts.Token);

            var status = doc.RootElement.TryGetProperty("status", out var statusEl) && statusEl.TryGetInt32(out var s) ? s : 0;
            if (status != 1 || !doc.RootElement.TryGetProperty("product", out var prod) || prod.ValueKind != JsonValueKind.Object)
                return null;

            var name = prod.TryGetProperty("product_name", out var nameEl)
                ? nameEl.GetString()?.Trim()
                : null;
            if (string.IsNullOrWhiteSpace(name))
                return null;

            var brand = prod.TryGetProperty("brands", out var brandEl)
                ? brandEl.GetString()?.Split(',')[0]?.Trim()
                : null;

            var nutriments = prod.TryGetProperty("nutriments", out var nutrEl) && nutrEl.ValueKind == JsonValueKind.Object
                ? nutrEl
                : default;

            var kcal = nutriments.ValueKind == JsonValueKind.Object ? ReadNutriment(nutriments, "energy-kcal_100g") : 0;
            var protein = nutriments.ValueKind == JsonValueKind.Object ? ReadNutriment(nutriments, "proteins_100g") : 0;
            var carbs = nutriments.ValueKind == JsonValueKind.Object ? ReadNutriment(nutriments, "carbohydrates_100g") : 0;
            var fat = nutriments.ValueKind == JsonValueKind.Object ? ReadNutriment(nutriments, "fat_100g") : 0;

            var servingQty = prod.TryGetProperty("serving_quantity", out var sqEl) && sqEl.TryGetDouble(out var parsedQty) && parsedQty > 0
                ? parsedQty
                : 0;
            if (servingQty <= 0 && prod.TryGetProperty("serving_size", out var ssEl))
            {
                var match = Regex.Match(ssEl.GetString() ?? string.Empty, @"(\d+(?:\.\d+)?)");
                if (match.Success && double.TryParse(match.Groups[1].Value, out var gVal) && gVal > 0)
                    servingQty = gVal;
            }
            var servingDefault = servingQty > 0 ? Math.Clamp(servingQty, 1, 2000) : 100;

            var item = new FoodItem
            {
                Name = string.IsNullOrWhiteSpace(brand) ? name : $"{name} ({brand})",
                Description = $"Barcode {normalized} via Open Food Facts",
                Barcode = normalized,
                CaloriesPer100g = (int)Math.Round(Math.Clamp(kcal, 0, 1200)),
                ProteinPer100g = (int)Math.Round(Math.Clamp(protein, 0, 100)),
                CarbsPer100g = (int)Math.Round(Math.Clamp(carbs, 0, 100)),
                FatPer100g = (int)Math.Round(Math.Clamp(fat, 0, 100)),
                Category = "openfoodfacts",
                Origin = string.IsNullOrWhiteSpace(brand) ? "international" : brand,
                IsVegetarian = true,
                IsVegan = false,
                ServingSizeDefault = servingDefault,
                CreatedByUserId = null
            };

            _context.FoodItems.Add(item);
            await _context.SaveChangesAsync(cancellationToken);

            return ToDto(item, cached: false, brand: brand);
        }
        catch
        {
            return null;
        }
    }
}
