

namespace FitForge.Domain;

public class CustomFood : AuditableEntity<int>
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int CaloriesPerServing { get; set; }
    public int ProteinPerServing { get; set; } // in grams
    public int CarbsPerServing { get; set; } // in grams
    public int FatPerServing { get; set; } // in grams
    public string? CustomCategory { get; set; }
    public bool IsVegetarian { get; set; }
    public bool IsVegan { get; set; }
    public double ServingSizeGrams { get; set; }

    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;

    public virtual ICollection<FoodLog> FoodLogs { get; set; } = new List<FoodLog>();
}
