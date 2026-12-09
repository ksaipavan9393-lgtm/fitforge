namespace FitForge.Domain;

public class SleepLog : AuditableEntity<int>
{
    public int UserId { get; set; }

    public int HoursSlept { get; set; }

    public int? DeepSleepMinutes { get; set; }

    public int? RemSleepMinutes { get; set; }

    public int? LightSleepMinutes { get; set; }

    public double? SleepQualityScore { get; set; }

    public string? SleepNotes { get; set; }

    public DateTime SleepDate { get; set; }

    public virtual User User { get; set; } = null!;
}