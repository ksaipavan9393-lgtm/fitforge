namespace FitForge.Domain;

public class User : AuditableEntity<int>
{
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string? RefreshToken { get; set; }
    public DateTime? RefreshTokenExpiryTime { get; set; }
    public bool IsEmailConfirmed { get; set; }
    public string? ProfileImageUrl { get; set; }
    public DateTime? LastLogin { get; set; }
    public bool IsTwoFactorEnabled { get; set; }
    public string? TwoFactorSecret { get; set; }
    public bool IsLockedOut { get; set; }
    public DateTime? LockEndTime { get; set; }
    public int FailedLoginAttempts { get; set; }
    public string? PasswordResetToken { get; set; }
    public DateTime? PasswordResetTokenExpiry { get; set; }

    public virtual UserProfile? UserProfile { get; set; }
    public virtual ICollection<RefreshToken> RefreshTokens { get; set; } = new List<RefreshToken>();
    public virtual ICollection<WorkoutSession> WorkoutSessions { get; set; } = new List<WorkoutSession>();
    public virtual ICollection<WorkoutSet> WorkoutSets { get; set; } = new List<WorkoutSet>();
    public virtual ICollection<PersonalRecord> PersonalRecords { get; set; } = new List<PersonalRecord>();
    public virtual ICollection<Meal> Meals { get; set; } = new List<Meal>();
    public virtual ICollection<FoodLog> FoodLogs { get; set; } = new List<FoodLog>();
    public virtual ICollection<WaterLog> WaterLogs { get; set; } = new List<WaterLog>();
    public virtual ICollection<Measurement> Measurements { get; set; } = new List<Measurement>();
    public virtual ICollection<ProgressPhoto> ProgressPhotos { get; set; } = new List<ProgressPhoto>();
    public virtual ICollection<AIConversation> AIConversations { get; set; } = new List<AIConversation>();
    public virtual ICollection<AIChatMessage> AIChatMessages { get; set; } = new List<AIChatMessage>();
    public virtual ICollection<Notification> Notifications { get; set; } = new List<Notification>();
    public virtual ICollection<UserPreference> UserPreferences { get; set; } = new List<UserPreference>();
    public virtual ICollection<ConnectedHealthSource> ConnectedHealthSources { get; set; } = new List<ConnectedHealthSource>();

    public virtual ICollection<SleepLog> SleepLogs { get; set; } = new List<SleepLog>();
}