namespace FitForge.Domain;

public class WorkoutDay : AuditableEntity<int>
{
    public string DayName { get; set; } = string.Empty; // Monday, Day 1, etc.
    public int DisplayOrder { get; set; }
    public string? Notes { get; set; }

    public int WorkoutPlanId { get; set; }
    public virtual WorkoutPlan WorkoutPlan { get; set; } = null!;

    public virtual ICollection<WorkoutExercise> WorkoutExercises { get; set; } = new List<WorkoutExercise>();
}