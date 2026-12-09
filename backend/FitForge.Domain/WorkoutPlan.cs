namespace FitForge.Domain;

public class WorkoutPlan : AuditableEntity<int>
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? PlanType { get; set; } // 3-day, 4-day, PPL, UpperLower, etc.
    public string? TargetGoal { get; set; } // weight loss, muscle gain, strength, endurance
    public int DurationPerSession { get; set; } // in minutes
    public int WeeksDuration { get; set; }
    public int DifficultyLevel { get; set; } // beginner, intermediate, advanced
    public string? TargetAudience { get; set; } // men, women, general
    public bool IsActive { get; set; }
    public int DisplayOrder { get; set; }

    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;

    public virtual ICollection<WorkoutDay> WorkoutDays { get; set; } = new List<WorkoutDay>();
    public virtual ICollection<PersonalRecord> PersonalRecords { get; set; } = new List<PersonalRecord>();
}