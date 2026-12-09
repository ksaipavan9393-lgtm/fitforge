namespace FitForge.Application.Exercises;

public class ExerciseDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Instructions { get; set; } = string.Empty;
    public string SafetyConsiderations { get; set; } = string.Empty;
    public string Alternatives { get; set; } = string.Empty;
    public string TargetReps { get; set; } = string.Empty;
    public string TargetSets { get; set; } = string.Empty;
}