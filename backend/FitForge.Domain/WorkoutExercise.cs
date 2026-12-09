namespace FitForge.Domain;

public class WorkoutExercise : AuditableEntity<int>
{
    public string ExerciseName { get; set; } = string.Empty;
    public int Sets { get; set; }
    public int Reps { get; set; }
    public double? Weight { get; set; } // in kg
    public string? Notes { get; set; }

    public int WorkoutDayId { get; set; }
    public virtual WorkoutDay WorkoutDay { get; set; } = null!;
    public int ExerciseId { get; set; }
    public virtual Exercise Exercise { get; set; } = null!;
}