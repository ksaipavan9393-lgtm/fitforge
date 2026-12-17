using System.ComponentModel.DataAnnotations;

namespace FitForge.Application.Nutrition;

public class ExternalFoodPayload
{
    [Required, MinLength(2), MaxLength(160)]
    public string Name { get; set; } = string.Empty;
    [Range(0, 1200)]
    public int CaloriesPer100g { get; set; }
    [Range(0, 100)]
    public int ProteinPer100g { get; set; }
    [Range(0, 100)]
    public int CarbsPer100g { get; set; }
    [Range(0, 100)]
    public int FatPer100g { get; set; }
    [MaxLength(64)]
    public string? Category { get; set; }
    [Range(1, 2000)]
    public double ServingSizeDefault { get; set; } = 100;
}

public class CreateFoodLogRequest
{
    public int? FoodItemId { get; set; }
    public int? CustomFoodId { get; set; }
    public ExternalFoodPayload? ExternalFood { get; set; }
    [MaxLength(64)]
    public string MealName { get; set; } = "Daily";
    [Range(0.1, 10000)]
    public double? PortionSize { get; set; }
    [Range(0.1, 100)]
    public double? Servings { get; set; }
    [MaxLength(32)]
    public string? Date { get; set; }
}

public class FoodLogEntryDto
{
    public int Id { get; set; }
    public int? FoodItemId { get; set; }
    public int? CustomFoodId { get; set; }
    public string FoodName { get; set; } = string.Empty;
    public string MealName { get; set; } = string.Empty;
    public double PortionSize { get; set; }
    public int Calories { get; set; }
    public int Protein { get; set; }
    public int Carbs { get; set; }
    public int Fat { get; set; }
    public DateTime LoggedAt { get; set; }
}

public class DailyFoodLogsResponse
{
    public string Date { get; set; } = string.Empty;
    public int TotalCalories { get; set; }
    public int TotalProtein { get; set; }
    public int TotalCarbs { get; set; }
    public int TotalFat { get; set; }
    public List<FoodLogEntryDto> Items { get; set; } = new();
}

public class LogWaterRequest
{
    [Range(-2000, 5000)]
    public int AmountMl { get; set; }
    [MaxLength(32)]
    public string? Date { get; set; }
}

public class DailyWaterResponse
{
    public string Date { get; set; } = string.Empty;
    public int TotalMl { get; set; }
    public List<WaterLogEntryDto> Entries { get; set; } = new();
}

public class WaterLogEntryDto
{
    public int Id { get; set; }
    public int AmountMl { get; set; }
    public DateTime DrinkTime { get; set; }
}

public class RecipeIngredientRequest
{
    public int FoodItemId { get; set; }
    public ExternalFoodPayload? ExternalFood { get; set; }
    [Range(1, 5000)]
    public double Grams { get; set; }
}

public class CreateRecipeRequest
{
    [Required, MinLength(1), MaxLength(120)]
    public string Name { get; set; } = string.Empty;
    [Range(1, 50)]
    public int Servings { get; set; } = 1;
    [Required, MaxLength(50)]
    public List<RecipeIngredientRequest> Ingredients { get; set; } = new();
    public bool LogImmediately { get; set; }
    [MaxLength(64)]
    public string MealName { get; set; } = "Lunch";
    [MaxLength(32)]
    public string? Date { get; set; }
}

public class RecipeIngredientDto
{
    public int FoodItemId { get; set; }
    public string FoodName { get; set; } = string.Empty;
    public double Grams { get; set; }
}

public class RecipeDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public int Servings { get; set; }
    public int CaloriesPerServing { get; set; }
    public int ProteinPerServing { get; set; }
    public int CarbsPerServing { get; set; }
    public int FatPerServing { get; set; }
    public double ServingSizeGrams { get; set; }
    public List<RecipeIngredientDto> Ingredients { get; set; } = new();
}
