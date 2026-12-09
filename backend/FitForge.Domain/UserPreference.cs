namespace FitForge.Domain;

public class UserPreference : AuditableEntity<int>
{
    public bool NotificationsEnabled { get; set; }
    public bool EmailNotifications { get; set; }
    public bool SMSNotifications { get; set; }
    public bool DarkMode { get; set; }
    public string? MeasurementUnitPreference { get; set; } // metric, imperial
    public string? CurrencyPreference { get; set; }
    public string? LanguageCode { get; set; } // en-IN, en-US, etc.
    public string? Timezone { get; set; }
    public string? DietaryPreferences { get; set; } // comma-separated or JSON tags

    public int UserId { get; set; }
    public virtual User User { get; set; } = null!;
}