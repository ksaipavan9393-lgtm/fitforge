

namespace FitForge.Domain;

public class Exercise : AuditableEntity<int>
{
    public string Name { get; set; } = string.Empty;
    public string? Instructions { get; set; }
    public string? SafetyNotes { get; set; }
    public string? AlternativeExercises { get; set; }
    public string? TargetMuscles { get; set; }
    public string? EquipmentNeeded { get; set; }
    public double? MetValue { get; set; } // MET value for calorie calculation
    public int DisplayOrder { get; set; }
    public bool IsActive { get; set; }
    public string? DefaultUnit { get; set; } // kg, lbs, reps, etc.

    public string Category { get; set; } = "chest";
    public string SafetyConsiderations { get; set; } = "";
    public string Alternatives { get; set; } = "";
    public string TargetReps { get; set; } = "8-12";
    public string TargetSets { get; set; } = "3-4";

    public virtual ICollection<ExerciseMuscle> ExerciseMuscles { get; set; } = new List<ExerciseMuscle>();
    public virtual ICollection<WorkoutExercise> WorkoutExercises { get; set; } = new List<WorkoutExercise>();
    public virtual ICollection<PersonalRecord> PersonalRecords { get; set; } = new List<PersonalRecord>();
}
