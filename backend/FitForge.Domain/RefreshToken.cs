namespace FitForge.Domain;

public class RefreshToken : AuditableEntity<int>
{
    public string Token { get; set; } = string.Empty;
    public DateTime Expires { get; set; }
    public bool IsRevoked { get; set; }
    public string? ReplacedByToken { get; set; }
    public int UserId { get; set; }

    public virtual User User { get; set; } = null!;
}