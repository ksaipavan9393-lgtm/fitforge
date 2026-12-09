using System.ComponentModel.DataAnnotations;

namespace FitForge.Application.Profiles;

public class UpdateProfileRequest
{
    [MaxLength(120)]
    public string? FullName { get; set; }
    [MaxLength(500)]
    public string? Bio { get; set; }
    [MaxLength(500)]
    public string? ProfileImageUrl { get; set; }
    [MaxLength(64)]
    public string? TimeZone { get; set; }
    [Range(80, 260)]
    public double? HeightCm { get; set; }
    [Range(20, 350)]
    public double? CurrentWeightKg { get; set; }
    [Range(20, 350)]
    public double? TargetWeightKg { get; set; }
    [Range(10, 110)]
    public int? Age { get; set; }
    [MaxLength(32)]
    public string? Gender { get; set; }
    [MaxLength(64)]
    public string? FitnessGoal { get; set; }
    [MaxLength(64)]
    public string? ActivityLevel { get; set; }
    [Range(10, 80)]
    public double? Bmi { get; set; }
    [Range(500, 6000)]
    public double? Bmr { get; set; }
    [Range(600, 10000)]
    public double? Tdee { get; set; }
    [Range(800, 10000)]
    public int? DailyCalories { get; set; }
    [Range(20, 600)]
    public int? ProteinTargetG { get; set; }
    [Range(0, 1200)]
    public int? CarbsTargetG { get; set; }
    [Range(10, 400)]
    public int? FatTargetG { get; set; }
    [MaxLength(30)]
    public List<string>? Preferences { get; set; }
    [MaxLength(1000)]
    public string? Notes { get; set; }
}
