namespace FitForge.Domain;

public class ExerciseMuscle
{
    public int ExerciseMuscleId { get; set; }
    public int ExerciseId { get; set; }
    public Exercise Exercise { get; set; } = null!;

    public int MuscleGroupId { get; set; }
    public MuscleGroup? MuscleGroup { get; set; }

    public string? Instructions { get; set; }
}
