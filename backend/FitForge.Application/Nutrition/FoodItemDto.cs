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
    public string Source { get; set; } = "local";
    public bool IsExternal { get; set; }
}

public class CreateCustomFoodRequest
{
    [Required, MinLength(2), MaxLength(120)]
    public string Name { get; set; } = string.Empty;

    public string? Description { get; set; }

    [Required]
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
