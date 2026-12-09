namespace FitForge.Application.Profiles;

public class UserProfileDto
{
    public int Id { get; set; }
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string? ProfileImageUrl { get; set; }
    public bool IsEmailConfirmed { get; set; }
    public double? HeightCm { get; set; }
    public double? CurrentWeightKg { get; set; }
    public double? TargetWeightKg { get; set; }
    public int? Age { get; set; }
    public string? Gender { get; set; }
    public string? FitnessGoal { get; set; }
    public string? ActivityLevel { get; set; }
    public double? Bmi { get; set; }
    public double? Bmr { get; set; }
    public double? Tdee { get; set; }
    public int? DailyCalories { get; set; }
    public int? ProteinTargetG { get; set; }
    public int? CarbsTargetG { get; set; }
    public int? FatTargetG { get; set; }
    public List<string> Preferences { get; set; } = new();
    public string? Notes { get; set; }
    public bool OnboardingCompleted { get; set; }
}

public class UserDto : UserProfileDto
{
}
