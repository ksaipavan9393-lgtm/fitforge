namespace FitForge.Domain;

public class ConnectedHealthSource : AuditableEntity<int>
{
    public string SourceName { get; set; } = string.Empty; // google fit, apple health, samsung health, etc.
    public string SourceId { get; set; } = string.Empty; // user's unique identifier on the platform
    public string Platform { get; set; } = string.Empty; // android, ios
    public string ConnectedAt { get; set; } = string.Empty;
    public bool IsActive { get; set; }

    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;
}