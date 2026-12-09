

namespace FitForge.Domain;

public class DailyActivity : AuditableEntity<int>
{
    public int Steps { get; set; }
    public int ActiveMinutes { get; set; }
    public int CaloriesBurned { get; set; }
    public DateTime Date { get; set; }

    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;
}
