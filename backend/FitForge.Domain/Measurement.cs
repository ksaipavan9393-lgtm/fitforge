namespace FitForge.Domain;

public class Measurement : AuditableEntity<int>
{
    public string Type { get; set; } = string.Empty; // weight, chest, waist, hips, etc.
    public double Value { get; set; }
    public string Unit { get; set; } = "kg"; // kg or cm
    public DateTime MeasurementDate { get; set; }

    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;
}