using System.ComponentModel.DataAnnotations;

namespace FitForge.Application.Nutrition;

public class FoodItemDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public int CaloriesPer100g { get; set; }
    public int CarbsPer100g { get; set; }
    public int ProteinPer100g { get; set; }
    public int FatPer100g { get; set; }
    public string Category { get; set; } = string.Empty;
    public string Origin { get; set; } = string.Empty;
    public bool IsVegetarian { get; set; }
    public bool IsVegan { get; set; }
    public double ServingSizeDefault { get; set; }
    public string? Barcode { get; set; }
    public string? Brand { get; set; }
    public bool Cached { get; set; }
    public int CaloriesPerServing { get; set; }
    public int ProteinPerServing { get; set; }
    public int CarbsPerServing { get; set; }
    public int FatPerServing { get; set; }
    public string Source { get; set; } = "local";
    public bool IsExternal { get; set; }
}

public class CreateCustomFoodRequest
{
    [Required, MinLength(2), MaxLength(120)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(400)]
    public string? Description { get; set; }

    [MaxLength(64)]
    public string? Barcode { get; set; }

    [Required, MaxLength(64)]
    public string Category { get; set; } = "ingredient";

    [Range(0, 1200)]
    public int CaloriesPer100g { get; set; }

    [Range(0, 100)]
    public int ProteinPer100g { get; set; }

    [Range(0, 100)]
    public int CarbsPer100g { get; set; }

    [Range(0, 100)]
    public int FatPer100g { get; set; }

    [Range(1, 2000)]
    public double ServingSizeDefault { get; set; } = 100;

    public bool IsVegetarian { get; set; } = true;
    public bool IsVegan { get; set; }
}

public class ScanMealPhotoRequest
{
    public string? ImageBase64 { get; set; }
    [MaxLength(64)]
    public string? MimeType { get; set; }
    [MaxLength(32)]
    public string? MealType { get; set; }
    [MaxLength(200)]
    public string? HintText { get; set; }
}

public class ScannedMealItemDto
{
    public int? FoodItemId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string PortionLabel { get; set; } = "100 g";
    public double Grams { get; set; } = 100;
    public int Calories { get; set; }
    public int Protein { get; set; }
    public int Carbs { get; set; }
    public int Fat { get; set; }
    public int CaloriesPer100g { get; set; }
    public int ProteinPer100g { get; set; }
    public int CarbsPer100g { get; set; }
    public int FatPer100g { get; set; }
    public double Confidence { get; set; } = 0.85;
}

public class ScanMealPhotoResponse
{
    public string Source { get; set; } = "catalog-fallback";
    public string? Error { get; set; }
    public string MealType { get; set; } = "Lunch";
    public List<ScannedMealItemDto> Items { get; set; } = new();
}
