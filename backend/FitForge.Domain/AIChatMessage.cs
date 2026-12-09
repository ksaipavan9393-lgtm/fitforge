namespace FitForge.Domain;

public class AIChatMessage : AuditableEntity<int>
{
    public string Role { get; set; } = string.Empty; // user, assistant, system
    public string Content { get; set; } = string.Empty;
    public bool IsVisited { get; set; } // for UI tracking

    public int AIConversationId { get; set; }
    public virtual AIConversation AIConversation { get; set; } = null!;
}