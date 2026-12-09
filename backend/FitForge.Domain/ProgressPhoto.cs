namespace FitForge.Domain;

public class ProgressPhoto : AuditableEntity<int>
{
    public string Url { get; set; } = string.Empty;
    public string Type { get; set; } = string.Empty; // front, side, back, chest, etc.
    public string Description { get; set; } = string.Empty;
    public DateTime DateTaken { get; set; }

    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;
}