using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace FitForge.Application.Workouts;

public class WorkoutPlanDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public int EstimatedDuration { get; set; }
    public int ExerciseCount { get; set; }
}

public class WorkoutSessionDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public DateTime Date { get; set; }
    public DateTime? EndTime { get; set; }
    public int DurationMinutes { get; set; }
    public int TotalSets { get; set; }
    public int TotalReps { get; set; }
    public decimal TotalWeight { get; set; }
    public decimal? CurrentPR { get; set; }
    public int PrCount { get; set; }
    public string Status { get; set; } = string.Empty;
    public List<WorkoutSetDto> Sets { get; set; } = new();
}

public class WorkoutSetDto
{
    public int Id { get; set; }
    public int ExerciseId { get; set; }
    public string ExerciseName { get; set; } = string.Empty;
    public int Reps { get; set; }
    public decimal Weight { get; set; }
    public string? RPE { get; set; }
    public bool? IsPR { get; set; }
}

public class CreateWorkoutSessionRequest
{
    [MaxLength(120)]
    public string Name { get; set; } = string.Empty;
    public int PlanId { get; set; }
}

public class LogWorkoutSetRequest
{
    [Range(1, int.MaxValue)]
    public int ExerciseId { get; set; }
    [Range(1, 500)]
    public int Reps { get; set; }
    [Range(0, 2000)]
    public decimal Weight { get; set; }
    [MaxLength(16)]
    public string? RPE { get; set; }
}

public class LogWeeklyBaselineRequest
{
    [Range(1, int.MaxValue)]
    public int ExerciseId { get; set; }
    [Range(0, 2000)]
    public double WeightKg { get; set; }
    [Range(1, 500)]
    public int Reps { get; set; }
    [Range(1, 20)]
    public int SetsCount { get; set; } = 3;
    [MaxLength(32)]
    public string? Date { get; set; }
    [MaxLength(500)]
    public string? Notes { get; set; }
}

public class WeeklyTonnagePointDto
{
    public string WeekLabel { get; set; } = string.Empty;
    public string WeekStart { get; set; } = string.Empty;
    public double TotalTonnageKg { get; set; }
    public int TotalSets { get; set; }
    public double ChangeKg { get; set; }
    public double DeltaPercent { get; set; }
}

public class ExerciseWeekPointDto
{
    public string WeekLabel { get; set; } = string.Empty;
    public string WeekStart { get; set; } = string.Empty;
    public double TopWeightKg { get; set; }
    public int RepsAtTopWeight { get; set; }
    [JsonPropertyName("estimated1RM")]
    public double Estimated1RM { get; set; }
    public double ExerciseVolumeKg { get; set; }
    public double WeightDeltaKg { get; set; }
    public int TotalSets { get; set; }
}

public class NextSessionTargetDto
{
    public double WeightKg { get; set; }
    public int Reps { get; set; }
    public string Recommendation { get; set; } = string.Empty;
}

public class ExercisePersonalRecordsDto
{
    public double MaxWeightKg { get; set; }
    [JsonPropertyName("best1RM")]
    public double Best1RM { get; set; }
    public double BestSetVolumeKg { get; set; }
}

public class ExerciseProgressDto
{
    public int ExerciseId { get; set; }
    public string ExerciseName { get; set; } = string.Empty;
    public string MuscleGroup { get; set; } = string.Empty;
    public double CurrentTopWeightKg { get; set; }
    public double WeightDeltaKg { get; set; }
    [JsonPropertyName("currentEstimated1RM")]
    public double CurrentEstimated1RM { get; set; }
    public NextSessionTargetDto NextSessionTarget { get; set; } = new();
    public ExercisePersonalRecordsDto PersonalRecords { get; set; } = new();
    public List<ExerciseWeekPointDto> WeeklyPoints { get; set; } = new();
}

public class MuscleGroupVolumeDto
{
    public string MuscleGroup { get; set; } = string.Empty;
    public int WorkingSets { get; set; }
    public int TargetMin { get; set; } = 10;
    public int TargetMax { get; set; } = 20;
    public string Status { get; set; } = "below";
}

public class PersonalRecordSummaryDto
{
    public string ExerciseName { get; set; } = string.Empty;
    public double Value { get; set; }
    public string Unit { get; set; } = "kg";
    public string Type { get; set; } = string.Empty;
}

public class WorkoutProgressResponseDto
{
    public double CurrentWeekTonnageKg { get; set; }
    public double PreviousWeekTonnageKg { get; set; }
    public double TonnageChangeKg { get; set; }
    public double TonnageChangePct { get; set; }
    public int CurrentWeekSets { get; set; }
    public List<WeeklyTonnagePointDto> WeeklyVolume { get; set; } = new();
    public List<ExerciseProgressDto> ExerciseProgress { get; set; } = new();
    public List<MuscleGroupVolumeDto> MuscleGroupSets { get; set; } = new();
    public PersonalRecordSummaryDto? HeaviestWeight { get; set; }
    public PersonalRecordSummaryDto? BestVolumeSet { get; set; }
    public PersonalRecordSummaryDto? BestEstimated1Rm { get; set; }
}

public class WorkoutSplitExerciseDto
{
    public int ExerciseId { get; set; }
    public string ExerciseName { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public int TargetSets { get; set; }
    public int TargetReps { get; set; }
    public double StartingWeightKg { get; set; }
    public double LastWeightKg { get; set; }
    public int LastReps { get; set; }
    public double WeeklyTonnageKg { get; set; }
    public NextSessionTargetDto NextTarget { get; set; } = new();
}

public class WorkoutSplitDayDto
{
    public string DayName { get; set; } = string.Empty;
    public string Focus { get; set; } = string.Empty;
    public bool IsRestDay { get; set; }
    public List<WorkoutSplitExerciseDto> Exercises { get; set; } = new();
}

public class WorkoutSplitDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public bool IsPreset { get; set; }
    public List<WorkoutSplitDayDto> Days { get; set; } = new();
}

public class CreateSplitExerciseRequest
{
    [Range(1, int.MaxValue)]
    public int ExerciseId { get; set; }
    [Range(1, 12)]
    public int Sets { get; set; } = 3;
    [Range(1, 100)]
    public int Reps { get; set; } = 10;
    [Range(0, 1000)]
    public double? Weight { get; set; }
}

public class CreateSplitDayRequest
{
    [Required, MaxLength(40)]
    public string DayName { get; set; } = string.Empty;
    [MaxLength(80)]
    public string? Focus { get; set; }
    public bool IsRestDay { get; set; }
    [MaxLength(40)]
    public List<CreateSplitExerciseRequest> Exercises { get; set; } = new();
}

public class CreateSplitRequest
{
    [Required, MaxLength(120)]
    public string Name { get; set; } = string.Empty;
    [MaxLength(300)]
    public string? Description { get; set; }
    [Required, MaxLength(14)]
    public List<CreateSplitDayRequest> Days { get; set; } = new();
}
