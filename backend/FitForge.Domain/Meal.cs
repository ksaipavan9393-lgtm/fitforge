namespace FitForge.Domain;

public class Meal : AuditableEntity<int>
{
    public string Name { get; set; } = string.Empty; // breakfast, lunch, dinner, snack
    public DateTime MealTime { get; set; }
    public int Calories { get; set; }
    public int Protein { get; set; } // in grams
    public int Carbs { get; set; } // in grams
    public int Fat { get; set; } // in grams

    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;

    public virtual ICollection<FoodLog> FoodLogs { get; set; } = new List<FoodLog>();
}