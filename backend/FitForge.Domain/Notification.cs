namespace FitForge.Domain;

public class Notification : AuditableEntity<int>
{
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string? Type { get; set; } // workout_reminder, milestone_achieved, etc.
    public bool IsRead { get; set; }
    public bool IsSent { get; set; }
    public DateTime Created { get; set; }

    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;
}