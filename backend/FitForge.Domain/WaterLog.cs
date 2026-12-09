namespace FitForge.Domain;

public class WaterLog : AuditableEntity<int>
{
    public int AmountMl { get; set; } // amount in milliliters
    public DateTime DrinkTime { get; set; }
    public DateOnly LogDate { get; set; }

    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;
}