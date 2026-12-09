namespace FitForge.Domain;

public class PersonalRecord : AuditableEntity<int>
{
    public string Title { get; set; } = string.Empty; // e.g., "Bodyweight Bench Press PR"
    public string ExerciseName { get; set; } = string.Empty;
    public double Value { get; set; } // e.g., 1RM weight in kg
    public string Unit { get; set; } = "kg";
    public string Type { get; set; } = string.Empty; // strength, endurance, etc.
    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;

    public override string ToString() => $"{Title}: {Value} {Unit}";
}