namespace FitForge.Domain;

public class WorkoutSet : AuditableEntity<int>
{
    public int Reps { get; set; }
    public double Weight { get; set; } // in kg
    public double? RPE { get; set; }
    public int? RIR { get; set; }
    public string? Notes { get; set; }

    public int WorkoutSessionId { get; set; }
    public virtual WorkoutSession WorkoutSession { get; set; } = null!;

    public int ExerciseId { get; set; }
    public virtual Exercise Exercise { get; set; } = null!;

    public int? PersonalRecordId { get; set; }
    public virtual PersonalRecord? PersonalRecord { get; set; }
}