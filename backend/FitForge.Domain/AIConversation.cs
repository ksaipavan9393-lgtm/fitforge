namespace FitForge.Domain;

public class AIConversation : AuditableEntity<int>
{
    public string Title { get; set; } = string.Empty;
    public string Provider { get; set; } = string.Empty; // openai, anthropic, etc.
    public string Model { get; set; } = string.Empty;
    public bool IsArchived { get; set; }
    public bool IsDeleted { get; set; }

    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;

    public virtual ICollection<AIChatMessage> AIChatMessages { get; set; } = new List<AIChatMessage>();
}