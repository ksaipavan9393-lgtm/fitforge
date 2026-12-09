namespace FitForge.Domain;

public class WorkoutSession : AuditableEntity<int>
{
    public string? Notes { get; set; }
    public DateTime StartTime { get; set; }
    public DateTime? EndTime { get; set; }
    public int Duration { get; set; } // in minutes
    public double? TotalCalories { get; set; }
    public double? TotalVolume { get; set; } // sum of weight × reps × sets
    public int RPE { get; set; } // Rate of Perceived Exertion 1-10
    public int RIR { get; set; } // Reps in Reserve 0-5
    public int? RestDuration { get; set; } // in seconds

    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;

    public virtual ICollection<WorkoutSet> WorkoutSets { get; set; } = new List<WorkoutSet>();
}