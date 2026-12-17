using System.Security.Claims;
using System.Text.Json;
using System.Text.RegularExpressions;
using FitForge.Application.AI;
using FitForge.Application.Common;
using FitForge.Domain;
using FitForge.Infrastructure;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace FitForge.Application.Nutrition;

public class NutritionService : FoodService, INutritionService
{
    private readonly FitForgeDbContext _context;
    private readonly IHttpContextAccessor _httpContextAccessor;
    private readonly IAIClient? _aiClient;

    public NutritionService(
        FitForgeDbContext context,
        IHttpContextAccessor httpContextAccessor,
        IHttpClientFactory? httpClientFactory = null,
        IAIClient? aiClient = null,
        IMemoryCache? memoryCache = null)
        : base(context, httpClientFactory, memoryCache)
    {
        _context = context;
        _httpContextAccessor = httpContextAccessor;
        _aiClient = aiClient;
    }

    private int GetAuthenticatedUserId()
    {
        var raw = _httpContextAccessor.HttpContext?.User?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!int.TryParse(raw, out var userId) || userId <= 0)
            throw new UnauthorizedAccessException("Authentication is required.");
        return userId;
    }

    private async Task<string?> GetUserTimeZoneIdAsync(int userId)
    {
        return await _context.UserProfiles
            .AsNoTracking()
            .Where(p => p.UserId == userId)
            .Select(p => p.Timezone)
            .FirstOrDefaultAsync();
    }

    private static DateOnly ResolveTargetDate(string? dateText, string? timeZoneId)
    {
        return DateOnly.TryParse(dateText, out var parsedDate)
            ? parsedDate
            : TimeZoneHelper.GetUserToday(timeZoneId);
    }

    public async Task<DailyFoodLogsResponse> GetFoodLogsAsync(DateOnly? date = null)
    {
        var userId = GetAuthenticatedUserId();
        var tz = await GetUserTimeZoneIdAsync(userId);
        var targetDate = date ?? TimeZoneHelper.GetUserToday(tz);
        var (startUtc, endUtc) = TimeZoneHelper.GetLocalDayBoundsUtc(targetDate, tz);

        var logs = await _context.FoodLogs
            .AsNoTracking()
            .Include(l => l.FoodItem)
            .Include(l => l.CustomFood)
            .Include(l => l.Meal)
            .Where(l => l.UserId == userId &&
                        (l.LogDate == targetDate ||
                         (l.LogDate == default && l.CreatedOn >= startUtc && l.CreatedOn < endUtc)))
            .OrderByDescending(l => l.CreatedOn)
            .Select(l => new FoodLogEntryDto
            {
                Id = l.Id,
                FoodItemId = l.FoodItemId,
                CustomFoodId = l.CustomFoodId,
                FoodName = l.CustomFood != null
                    ? l.CustomFood.Name
                    : (l.FoodItem != null ? l.FoodItem.Name : "Meal"),
                MealName = l.Meal.Name,
                PortionSize = l.PortionSize,
                Calories = l.Calories,
                Protein = l.Protein,
                Carbs = l.Carbs,
                Fat = l.Fat,
                LoggedAt = l.CreatedOn
            })
            .ToListAsync();

        return new DailyFoodLogsResponse
        {
            Date = targetDate.ToString("yyyy-MM-dd"),
            TotalCalories = logs.Sum(x => x.Calories),
            TotalProtein = logs.Sum(x => x.Protein),
            TotalCarbs = logs.Sum(x => x.Carbs),
            TotalFat = logs.Sum(x => x.Fat),
            Items = logs
        };
    }

    public async Task<FoodLogEntryDto> LogFoodAsync(CreateFoodLogRequest request)
    {
        var userId = GetAuthenticatedUserId();
        int calories;
        int protein;
        int carbs;
        int fat;
        double portion;
        string itemName;
        int? foodItemId = null;
        int? customFoodId = null;

        if (request.CustomFoodId.HasValue && request.CustomFoodId.Value > 0)
        {
            var recipe = await _context.CustomFoods.AsNoTracking()
                .FirstOrDefaultAsync(c => c.Id == request.CustomFoodId.Value && c.UserId == userId);

            if (recipe == null)
                throw new KeyNotFoundException($"Recipe {request.CustomFoodId.Value} not found.");

            var servings = request.Servings.HasValue && request.Servings.Value > 0 ? request.Servings.Value : 1.0;
            calories = (int)Math.Round(recipe.CaloriesPerServing * servings);
            protein = (int)Math.Round(recipe.ProteinPerServing * servings);
            carbs = (int)Math.Round(recipe.CarbsPerServing * servings);
            fat = (int)Math.Round(recipe.FatPerServing * servings);
            portion = Math.Round((recipe.ServingSizeGrams > 0 ? recipe.ServingSizeGrams : 100) * servings, 1);
            itemName = recipe.Name;
            customFoodId = recipe.Id;
        }
        else if (request.FoodItemId.HasValue && request.FoodItemId.Value > 0)
        {
            var food = await _context.FoodItems.AsNoTracking()
                .FirstOrDefaultAsync(f => f.Id == request.FoodItemId.Value &&
                    (f.CreatedByUserId == null || f.CreatedByUserId == userId));

            if (food == null)
                throw new KeyNotFoundException($"Food item {request.FoodItemId.Value} not found.");

            portion = request.PortionSize.HasValue && request.PortionSize.Value > 0
                ? request.PortionSize.Value
                : (food.ServingSizeDefault > 0 ? food.ServingSizeDefault : 100);

            var scale = portion / 100.0;
            calories = (int)Math.Round(food.CaloriesPer100g * scale);
            protein = (int)Math.Round(food.ProteinPer100g * scale);
            carbs = (int)Math.Round(food.CarbsPer100g * scale);
            fat = (int)Math.Round(food.FatPer100g * scale);
            itemName = food.Name;
            foodItemId = food.Id;
        }
        else if (request.ExternalFood != null && !string.IsNullOrWhiteSpace(request.ExternalFood.Name))
        {
            var food = await EnsureExternalFoodSavedAsync(userId, request.ExternalFood);
            portion = request.PortionSize.HasValue && request.PortionSize.Value > 0
                ? request.PortionSize.Value
                : (food.ServingSizeDefault > 0 ? food.ServingSizeDefault : 100);

            var scale = portion / 100.0;
            calories = (int)Math.Round(food.CaloriesPer100g * scale);
            protein = (int)Math.Round(food.ProteinPer100g * scale);
            carbs = (int)Math.Round(food.CarbsPer100g * scale);
            fat = (int)Math.Round(food.FatPer100g * scale);
            itemName = food.Name;
            foodItemId = food.Id;
        }
        else
        {
            throw new ArgumentException("Either FoodItemId, CustomFoodId, or ExternalFood must be provided.");
        }

        var tz = await GetUserTimeZoneIdAsync(userId);
        var parsedDate = ResolveTargetDate(request.Date, tz);
        var (dayStart, dayEnd) = TimeZoneHelper.GetLocalDayBoundsUtc(parsedDate, tz);
        var mealName = string.IsNullOrWhiteSpace(request.MealName) ? "Daily" : request.MealName.Trim();

        var meal = await _context.Meals
            .FirstOrDefaultAsync(m => m.UserId == userId && m.Name == mealName && m.MealTime >= dayStart && m.MealTime < dayEnd);

        var userToday = TimeZoneHelper.GetUserToday(tz);
        var loggedAt = parsedDate == userToday
            ? DateTime.UtcNow
            : dayStart.AddHours(12);

        if (meal == null)
        {
            meal = new Meal
            {
                UserId = userId,
                Name = mealName,
                MealTime = loggedAt,
                CreatedOn = loggedAt
            };
            _context.Meals.Add(meal);
            await _context.SaveChangesAsync();
        }

        var log = new FoodLog
        {
            UserId = userId,
            MealId = meal.Id,
            FoodItemId = foodItemId,
            CustomFoodId = customFoodId,
            PortionSize = portion,
            Calories = calories,
            Protein = protein,
            Carbs = carbs,
            Fat = fat,
            LogDate = parsedDate,
            CreatedOn = loggedAt
        };

        meal.Calories += calories;
        meal.Protein += protein;
        meal.Carbs += carbs;
        meal.Fat += fat;

        _context.FoodLogs.Add(log);
        await _context.SaveChangesAsync();

        return new FoodLogEntryDto
        {
            Id = log.Id,
            FoodItemId = foodItemId,
            CustomFoodId = customFoodId,
            FoodName = itemName,
            MealName = meal.Name,
            PortionSize = log.PortionSize,
            Calories = log.Calories,
            Protein = log.Protein,
            Carbs = log.Carbs,
            Fat = log.Fat,
            LoggedAt = log.CreatedOn
        };
    }

    public async Task<bool> DeleteFoodLogAsync(int id)
    {
        var userId = GetAuthenticatedUserId();
        var log = await _context.FoodLogs
            .Include(l => l.Meal)
            .FirstOrDefaultAsync(l => l.Id == id && l.UserId == userId);

        if (log == null)
            return false;

        if (log.Meal != null)
        {
            log.Meal.Calories = Math.Max(0, log.Meal.Calories - log.Calories);
            log.Meal.Protein = Math.Max(0, log.Meal.Protein - log.Protein);
            log.Meal.Carbs = Math.Max(0, log.Meal.Carbs - log.Carbs);
            log.Meal.Fat = Math.Max(0, log.Meal.Fat - log.Fat);
        }

        _context.FoodLogs.Remove(log);
        await _context.SaveChangesAsync();
        return true;
    }

    public async Task<DailyWaterResponse> GetWaterAsync(DateOnly? date = null)
    {
        var userId = GetAuthenticatedUserId();
        var tz = await GetUserTimeZoneIdAsync(userId);
        var targetDate = date ?? TimeZoneHelper.GetUserToday(tz);
        var (startUtc, endUtc) = TimeZoneHelper.GetLocalDayBoundsUtc(targetDate, tz);

        var entries = await _context.WaterLogs
            .AsNoTracking()
            .Where(w => w.UserId == userId &&
                        (w.LogDate == targetDate ||
                         (w.LogDate == default && w.DrinkTime >= startUtc && w.DrinkTime < endUtc)))
            .OrderByDescending(w => w.DrinkTime)
            .Select(w => new WaterLogEntryDto
            {
                Id = w.Id,
                AmountMl = w.AmountMl,
                DrinkTime = w.DrinkTime
            })
            .ToListAsync();

        return new DailyWaterResponse
        {
            Date = targetDate.ToString("yyyy-MM-dd"),
            TotalMl = Math.Max(0, entries.Sum(e => e.AmountMl)),
            Entries = entries
        };
    }

    public async Task<DailyWaterResponse> LogWaterAsync(LogWaterRequest request)
    {
        var userId = GetAuthenticatedUserId();
        var tz = await GetUserTimeZoneIdAsync(userId);
        var parsedDate = ResolveTargetDate(request.Date, tz);
        var (dayStart, dayEnd) = TimeZoneHelper.GetLocalDayBoundsUtc(parsedDate, tz);

        var existingSum = await _context.WaterLogs
            .Where(w => w.UserId == userId &&
                        (w.LogDate == parsedDate ||
                         (w.LogDate == default && w.DrinkTime >= dayStart && w.DrinkTime < dayEnd)))
            .SumAsync(w => (int?)w.AmountMl) ?? 0;

        var clampedDelta = request.AmountMl < 0
            ? -Math.Min(Math.Max(0, existingSum), Math.Abs(request.AmountMl))
            : request.AmountMl;

        if (clampedDelta != 0)
        {
            var userToday = TimeZoneHelper.GetUserToday(tz);
            var drinkTime = parsedDate == userToday
                ? DateTime.UtcNow
                : dayStart.AddHours(12);

            _context.WaterLogs.Add(new WaterLog
            {
                UserId = userId,
                AmountMl = clampedDelta,
                DrinkTime = drinkTime,
                LogDate = parsedDate,
                CreatedOn = drinkTime
            });
            await _context.SaveChangesAsync();
        }

        return await GetWaterAsync(parsedDate);
    }

    private sealed record StoredRecipeMeta(int Servings, List<RecipeIngredientDto> Ingredients);

    public async Task<IEnumerable<RecipeDto>> GetRecipesAsync()
    {
        var userId = GetAuthenticatedUserId();
        var items = await _context.CustomFoods
            .AsNoTracking()
            .Where(c => c.UserId == userId)
            .OrderByDescending(c => c.CreatedOn)
            .ToListAsync();

        return items.Select(c =>
        {
            StoredRecipeMeta? meta = null;
            if (!string.IsNullOrWhiteSpace(c.Description))
            {
                try
                {
                    meta = JsonSerializer.Deserialize<StoredRecipeMeta>(c.Description);
                }
                catch
                {
                    meta = null;
                }
            }

            return new RecipeDto
            {
                Id = c.Id,
                Name = c.Name,
                Servings = meta?.Servings ?? 1,
                CaloriesPerServing = c.CaloriesPerServing,
                ProteinPerServing = c.ProteinPerServing,
                CarbsPerServing = c.CarbsPerServing,
                FatPerServing = c.FatPerServing,
                ServingSizeGrams = c.ServingSizeGrams,
                Ingredients = meta?.Ingredients ?? new List<RecipeIngredientDto>()
            };
        }).ToList();
    }

    public async Task<RecipeDto> CreateRecipeAsync(CreateRecipeRequest request)
    {
        var userId = GetAuthenticatedUserId();
        if (string.IsNullOrWhiteSpace(request.Name))
            throw new ArgumentException("Recipe name is required.");
        if (request.Ingredients == null || request.Ingredients.Count == 0)
            throw new ArgumentException("At least one ingredient is required.");

        var foodIds = request.Ingredients
            .Where(i => i.FoodItemId > 0)
            .Select(i => i.FoodItemId)
            .Distinct()
            .ToList();
        var foods = await _context.FoodItems
            .AsNoTracking()
            .Where(f => foodIds.Contains(f.Id) && (f.CreatedByUserId == null || f.CreatedByUserId == userId))
            .ToDictionaryAsync(f => f.Id);

        double totalCal = 0;
        double totalPro = 0;
        double totalCarb = 0;
        double totalFat = 0;
        double totalGrams = 0;
        bool allVeg = true;
        bool allVegan = true;
        var ingredientDtos = new List<RecipeIngredientDto>();

        foreach (var ing in request.Ingredients)
        {
            FoodItem? food = null;
            if (ing.FoodItemId > 0 && foods.TryGetValue(ing.FoodItemId, out var existingFood))
            {
                food = existingFood;
            }
            else if (ing.ExternalFood != null && !string.IsNullOrWhiteSpace(ing.ExternalFood.Name))
            {
                food = await EnsureExternalFoodSavedAsync(userId, ing.ExternalFood);
            }

            if (food == null)
                throw new KeyNotFoundException($"Food item {ing.FoodItemId} not found.");

            var scale = ing.Grams / 100.0;
            totalCal += food.CaloriesPer100g * scale;
            totalPro += food.ProteinPer100g * scale;
            totalCarb += food.CarbsPer100g * scale;
            totalFat += food.FatPer100g * scale;
            totalGrams += ing.Grams;
            allVeg = allVeg && food.IsVegetarian;
            allVegan = allVegan && food.IsVegan;

            ingredientDtos.Add(new RecipeIngredientDto
            {
                FoodItemId = food.Id,
                FoodName = food.Name,
                Grams = ing.Grams
            });
        }

        var servings = Math.Max(1, request.Servings);
        var metaJson = JsonSerializer.Serialize(new StoredRecipeMeta(servings, ingredientDtos));

        var custom = new CustomFood
        {
            UserId = userId,
            Name = request.Name.Trim(),
            Description = metaJson,
            CaloriesPerServing = (int)Math.Round(totalCal / servings),
            ProteinPerServing = (int)Math.Round(totalPro / servings),
            CarbsPerServing = (int)Math.Round(totalCarb / servings),
            FatPerServing = (int)Math.Round(totalFat / servings),
            ServingSizeGrams = Math.Round(totalGrams / servings, 1),
            CustomCategory = "recipe",
            IsVegetarian = allVeg,
            IsVegan = allVegan
        };

        _context.CustomFoods.Add(custom);
        await _context.SaveChangesAsync();

        if (request.LogImmediately)
        {
            await LogFoodAsync(new CreateFoodLogRequest
            {
                CustomFoodId = custom.Id,
                Servings = 1,
                MealName = string.IsNullOrWhiteSpace(request.MealName) ? "Lunch" : request.MealName,
                Date = request.Date
            });
        }

        return new RecipeDto
        {
            Id = custom.Id,
            Name = custom.Name,
            Servings = servings,
            CaloriesPerServing = custom.CaloriesPerServing,
            ProteinPerServing = custom.ProteinPerServing,
            CarbsPerServing = custom.CarbsPerServing,
            FatPerServing = custom.FatPerServing,
            ServingSizeGrams = custom.ServingSizeGrams,
            Ingredients = ingredientDtos
        };
    }

    public async Task<bool> DeleteRecipeAsync(int id)
    {
        var userId = GetAuthenticatedUserId();
        var recipe = await _context.CustomFoods
            .FirstOrDefaultAsync(c => c.Id == id && c.UserId == userId);

        if (recipe == null)
            return false;

        var linkedLogs = await _context.FoodLogs
            .Where(l => l.CustomFoodId == id && l.UserId == userId)
            .ToListAsync();
        foreach (var log in linkedLogs)
        {
            log.CustomFoodId = null;
        }

        _context.CustomFoods.Remove(recipe);
        await _context.SaveChangesAsync();
        return true;
    }

    private async Task<FoodItem> EnsureExternalFoodSavedAsync(int userId, ExternalFoodPayload payload)
    {
        var trimmed = payload.Name.Trim();
        var existing = await _context.FoodItems
            .FirstOrDefaultAsync(f => f.Name.ToLower() == trimmed.ToLower() &&
                (f.CreatedByUserId == null || f.CreatedByUserId == userId));
        if (existing != null)
            return existing;

        var food = new FoodItem
        {
            Name = trimmed,
            Description = "Imported via Open Food Facts search",
            CaloriesPer100g = Math.Clamp(payload.CaloriesPer100g, 0, 1200),
            ProteinPer100g = Math.Clamp(payload.ProteinPer100g, 0, 100),
            CarbsPer100g = Math.Clamp(payload.CarbsPer100g, 0, 100),
            FatPer100g = Math.Clamp(payload.FatPer100g, 0, 100),
            Category = string.IsNullOrWhiteSpace(payload.Category) ? "openfoodfacts" : payload.Category.Trim().ToLowerInvariant(),
            Origin = "openfoodfacts",
            IsVegetarian = true,
            IsVegan = false,
            ServingSizeDefault = payload.ServingSizeDefault > 0 ? payload.ServingSizeDefault : 100,
            CreatedByUserId = userId
        };
        _context.FoodItems.Add(food);
        await _context.SaveChangesAsync();
        return food;
    }

    public async Task<ScanMealPhotoResponse> ScanMealPhotoAsync(
        ScanMealPhotoRequest request,
        CancellationToken cancellationToken = default)
    {
        var mealType = string.IsNullOrWhiteSpace(request.MealType) ? "Lunch" : request.MealType.Trim();
        var mimeType = string.IsNullOrWhiteSpace(request.MimeType) ? "image/jpeg" : request.MimeType.Trim();

        var catalogFoods = await _context.FoodItems
            .AsNoTracking()
            .Where(f => f.CreatedByUserId == null)
            .ToListAsync(cancellationToken);

        var eligibleFoods = catalogFoods
            .Where(f => !IsStandaloneCurd(f.Name))
            .ToList();

        var hasRealImage = !string.IsNullOrWhiteSpace(request.ImageBase64) && request.ImageBase64.Trim().Length > 32;
        if (!string.IsNullOrWhiteSpace(request.ImageBase64) && _aiClient != null)
        {
            var cleanBase64 = request.ImageBase64.Trim();
            var commaIdx = cleanBase64.IndexOf(',');
            if (cleanBase64.StartsWith("data:", StringComparison.OrdinalIgnoreCase) && commaIdx > 0)
            {
                cleanBase64 = cleanBase64[(commaIdx + 1)..];
            }

            var rawAi = await _aiClient.TryAnalyzeMealImageAsync(
                cleanBase64,
                mimeType,
                mealType,
                request.HintText,
                cancellationToken);

            var parsedItems = TryParseVisionMealItems(rawAi, eligibleFoods);
            if (parsedItems.Count > 0)
            {
                return new ScanMealPhotoResponse
                {
                    Source = "vision",
                    MealType = mealType,
                    Items = parsedItems
                };
            }

            if (hasRealImage && string.IsNullOrWhiteSpace(request.HintText))
            {
                return new ScanMealPhotoResponse
                {
                    Source = "vision-error",
                    Error = "AI Vision could not analyze this photo right now. Check your backend connection/API key or enter a meal hint.",
                    MealType = mealType,
                    Items = new List<ScannedMealItemDto>()
                };
            }
        }

        var fallbackItems = BuildCatalogFallbackItems(eligibleFoods, mealType, request.HintText);
        return new ScanMealPhotoResponse
        {
            Source = "catalog-fallback",
            MealType = mealType,
            Items = fallbackItems
        };
    }

    private static bool IsStandaloneCurd(string? name)
    {
        if (string.IsNullOrWhiteSpace(name)) return false;
        var lower = name.Trim().ToLowerInvariant();
        return lower == "curd" ||
               lower == "plain curd" ||
               lower == "dahi" ||
               lower == "curd (dahi)" ||
               lower.StartsWith("curd ") ||
               lower.StartsWith("plain curd");
    }

    private static List<ScannedMealItemDto> TryParseVisionMealItems(string? rawJsonText, List<FoodItem> catalog)
    {
        var results = new List<ScannedMealItemDto>();
        if (string.IsNullOrWhiteSpace(rawJsonText))
            return results;

        try
        {
            var cleanedRaw = Regex.Replace(rawJsonText.Trim(), @"^```(?:json)?\s*|\s*```$", string.Empty, RegexOptions.IgnoreCase);
            var match = Regex.Match(cleanedRaw, @"\[[\s\S]*\]");
            var jsonPayload = match.Success ? match.Value : cleanedRaw;
            using var doc = JsonDocument.Parse(jsonPayload);
            if (doc.RootElement.ValueKind != JsonValueKind.Array)
                return results;

            foreach (var el in doc.RootElement.EnumerateArray())
            {
                if (el.ValueKind != JsonValueKind.Object) continue;
                var name = el.TryGetProperty("name", out var nEl) ? nEl.GetString()?.Trim() : null;
                if (string.IsNullOrWhiteSpace(name) || IsStandaloneCurd(name)) continue;

                var grams = el.TryGetProperty("grams", out var gEl) && gEl.TryGetDouble(out var gVal) && gVal > 0
                    ? Math.Clamp(gVal, 5, 2000)
                    : 100;
                var cal = el.TryGetProperty("calories", out var cEl) && cEl.TryGetDouble(out var cVal) ? cVal : 0;
                var pro = el.TryGetProperty("protein", out var pEl) && pEl.TryGetDouble(out var pVal) ? pVal : 0;
                var carb = el.TryGetProperty("carbs", out var cbEl) && cbEl.TryGetDouble(out var cbVal) ? cbVal : 0;
                var fat = el.TryGetProperty("fat", out var fEl) && fEl.TryGetDouble(out var fVal) ? fVal : 0;
                var conf = el.TryGetProperty("confidence", out var cfEl) && cfEl.TryGetDouble(out var cfVal)
                    ? Math.Clamp(cfVal, 0.1, 1.0)
                    : 0.85;
                var portionLabel = el.TryGetProperty("portionLabel", out var plEl) && !string.IsNullOrWhiteSpace(plEl.GetString())
                    ? Regex.Replace(plEl.GetString()!.Trim(), @"\s*\(\d+(?:\.\d+)?\s*g\)$", string.Empty, RegexOptions.IgnoreCase).Trim()
                    : $"{Math.Round(grams)}g";

                var catalogMatch = catalog.FirstOrDefault(f =>
                    f.Name.Equals(name, StringComparison.OrdinalIgnoreCase) ||
                    f.Name.Contains(name, StringComparison.OrdinalIgnoreCase));

                var per100Cal = (int)Math.Round(Math.Clamp(cal * 100.0 / grams, 0, 1200));
                var per100Pro = (int)Math.Round(Math.Clamp(pro * 100.0 / grams, 0, 100));
                var per100Carb = (int)Math.Round(Math.Clamp(carb * 100.0 / grams, 0, 100));
                var per100Fat = (int)Math.Round(Math.Clamp(fat * 100.0 / grams, 0, 100));
                var preferVisionNutrition = cal > 0;
                results.Add(new ScannedMealItemDto
                {
                    FoodItemId = catalogMatch?.Id,
                    Name = catalogMatch?.Name ?? name,
                    PortionLabel = portionLabel,
                    Grams = Math.Round(grams, 1),
                    Calories = (int)Math.Round(Math.Clamp(cal, 0, 3000)),
                    Protein = (int)Math.Round(Math.Clamp(pro, 0, 300)),
                    Carbs = (int)Math.Round(Math.Clamp(carb, 0, 400)),
                    Fat = (int)Math.Round(Math.Clamp(fat, 0, 200)),
                    CaloriesPer100g = preferVisionNutrition ? per100Cal : (catalogMatch?.CaloriesPer100g ?? per100Cal),
                    ProteinPer100g = preferVisionNutrition ? per100Pro : (catalogMatch?.ProteinPer100g ?? per100Pro),
                    CarbsPer100g = preferVisionNutrition ? per100Carb : (catalogMatch?.CarbsPer100g ?? per100Carb),
                    FatPer100g = preferVisionNutrition ? per100Fat : (catalogMatch?.FatPer100g ?? per100Fat),
                    Confidence = Math.Round(conf, 2)
                });
                if (results.Count >= 6) break;
            }
        }
        catch
        {
            return new List<ScannedMealItemDto>();
        }

        return results;
    }

    private static List<ScannedMealItemDto> BuildCatalogFallbackItems(
        List<FoodItem> eligibleFoods,
        string mealType,
        string? hintText)
    {
        var results = new List<ScannedMealItemDto>();
        if (eligibleFoods.Count == 0)
            return results;

        var preferredSeeds = !string.IsNullOrWhiteSpace(hintText)
            ? hintText.Split(new[] { ',', ';', ' ' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            : mealType.ToLowerInvariant() switch
            {
                "breakfast" => new[] { "Idli", "Whole Egg", "Oats", "Banana" },
                "snacks" => new[] { "Roasted Chana", "Banana", "Peanut" },
                _ => new[] { "Roti", "Dal", "Paneer", "Chicken Breast" }
            };

        var usedIds = new HashSet<int>();
        foreach (var seed in preferredSeeds)
        {
            var match = eligibleFoods.FirstOrDefault(f =>
                !usedIds.Contains(f.Id) &&
                f.Name.Contains(seed, StringComparison.OrdinalIgnoreCase));
            if (match != null)
            {
                usedIds.Add(match.Id);
                results.Add(ToScannedItem(match, 0.82));
                if (results.Count >= 3) break;
            }
        }

        foreach (var fallbackFood in eligibleFoods)
        {
            if (results.Count >= 3) break;
            if (!usedIds.Contains(fallbackFood.Id))
            {
                usedIds.Add(fallbackFood.Id);
                results.Add(ToScannedItem(fallbackFood, 0.72));
            }
        }

        return results;
    }

    private static ScannedMealItemDto ToScannedItem(FoodItem food, double confidence)
    {
        var lower = food.Name.ToLowerInvariant();
        string portionLabel;
        double grams;

        if (lower.Contains("roti") || lower.Contains("chapati"))
        {
            portionLabel = "1 roti";
            grams = 35;
        }
        else if (lower.Contains("egg"))
        {
            portionLabel = "1 whole egg";
            grams = 50;
        }
        else if (lower.Contains("dal") || lower.Contains("sabzi") || lower.Contains("rajma") || lower.Contains("chole") || lower.Contains("rice"))
        {
            portionLabel = "1 katori";
            grams = 150;
        }
        else
        {
            grams = food.ServingSizeDefault > 0 ? food.ServingSizeDefault : 100;
            portionLabel = $"{Math.Round(grams)}g";
        }

        var factor = grams / 100.0;
        return new ScannedMealItemDto
        {
            FoodItemId = food.Id,
            Name = food.Name,
            PortionLabel = portionLabel,
            Grams = grams,
            Calories = (int)Math.Round(food.CaloriesPer100g * factor),
            Protein = (int)Math.Round(food.ProteinPer100g * factor),
            Carbs = (int)Math.Round(food.CarbsPer100g * factor),
            Fat = (int)Math.Round(food.FatPer100g * factor),
            CaloriesPer100g = food.CaloriesPer100g,
            ProteinPer100g = food.ProteinPer100g,
            CarbsPer100g = food.CarbsPer100g,
            FatPer100g = food.FatPer100g,
            Confidence = confidence
        };
    }
}
