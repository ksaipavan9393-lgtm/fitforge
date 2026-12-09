using System.Security.Claims;
using System.Text.Json;
using FitForge.Application.Common;
using FitForge.Domain;
using FitForge.Infrastructure;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;

namespace FitForge.Application.Nutrition;

public class NutritionService : FoodService, INutritionService
{
    private readonly FitForgeDbContext _context;
    private readonly IHttpContextAccessor _httpContextAccessor;

    public NutritionService(
        FitForgeDbContext context,
        IHttpContextAccessor httpContextAccessor,
        IHttpClientFactory? httpClientFactory = null)
        : base(context, httpClientFactory)
    {
        _context = context;
        _httpContextAccessor = httpContextAccessor;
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
                .FirstOrDefaultAsync(f => f.Id == request.FoodItemId.Value);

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
            .Where(f => foodIds.Contains(f.Id))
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
}
