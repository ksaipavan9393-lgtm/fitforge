namespace FitForge.Domain;

public class FoodLog : AuditableEntity<int>
{
    public int Calories { get; set; }
    public int Protein { get; set; } // in grams
    public int Carbs { get; set; } // in grams
    public int Fat { get; set; } // in grams

    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;

    public int MealId { get; set; }
    public virtual Meal Meal { get; set; } = null!;

    public int? FoodItemId { get; set; }
    public virtual FoodItem? FoodItem { get; set; }

    public int? CustomFoodId { get; set; }
    public virtual CustomFood? CustomFood { get; set; }

    public double PortionSize { get; set; } // in grams or default unit
    public DateOnly LogDate { get; set; }
}
