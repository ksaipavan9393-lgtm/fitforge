using System.ComponentModel.DataAnnotations;

namespace FitForge.Domain;

public class FoodItem : AuditableEntity<int>
{
    public string Name { get; set; } = string.Empty; // idli, rice, chicken breast, etc.
    public string? Description { get; set; }
    [MaxLength(64)]
    public string? Barcode { get; set; }
    public int CaloriesPer100g { get; set; }
    public int ProteinPer100g { get; set; } // in grams
    public int CarbsPer100g { get; set; } // in grams
    public int FatPer100g { get; set; } // in grams
    public string? Category { get; set; } // indian, international, protein, carb, fat, vegetable, fruit, etc.
    public string? Origin { get; set; } // india, international
    public bool IsVegetarian { get; set; }
    public bool IsVegan { get; set; }
    public double ServingSizeDefault { get; set; } // default serving size in grams
    public int? CreatedByUserId { get; set; }

    public virtual ICollection<FoodLog> FoodLogs { get; set; } = new List<FoodLog>();
}