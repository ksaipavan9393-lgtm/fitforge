namespace FitForge.Domain;

public class UserProfile : AuditableEntity<int>
{
    public string? FirstName { get; set; }
    public string? LastName { get; set; }
    public string? Gender { get; set; }
    public double? Height { get; set; } // in cm
    public double? Weight { get; set; } // in kg
    public double? TargetWeight { get; set; } // in kg
    public int? Age { get; set; }
    public double? BMI { get; set; }
    public double? BMR { get; set; } // Basal Metabolic Rate
    public double? TDEE { get; set; } // Total Daily Energy Expenditure
    public int? DailyCalories { get; set; }
    public int? ProteinTargetG { get; set; }
    public int? CarbsTargetG { get; set; }
    public int? FatTargetG { get; set; }
    public string? Notes { get; set; }
    public string? FitnessGoal { get; set; } // weight loss, muscle gain, maintenance, etc.
    public string? ActivityLevel { get; set; } // sedentary, light, moderate, active, very active
    public DateTime? DateOfBirth { get; set; }
    public string? Timezone { get; set; }
    public string? Currency { get; set; } // INR, USD, etc.

    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;
}