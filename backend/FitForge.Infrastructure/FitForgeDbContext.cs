using FitForge.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace FitForge.Infrastructure;

public class FitForgeDbContext : DbContext
{
    public FitForgeDbContext(DbContextOptions<FitForgeDbContext> options)
        : base(options)
    {
    }

    public DbSet<User> Users { get; set; }
    public DbSet<UserProfile> UserProfiles { get; set; }
    public DbSet<RefreshToken> RefreshTokens { get; set; }
    public DbSet<Exercise> Exercises { get; set; }
    public DbSet<ExerciseMuscle> ExerciseMuscles { get; set; }
    public DbSet<WorkoutPlan> WorkoutPlans { get; set; }
    public DbSet<WorkoutDay> WorkoutDays { get; set; }
    public DbSet<WorkoutExercise> WorkoutExercises { get; set; }
    public DbSet<WorkoutSession> WorkoutSessions { get; set; }
    public DbSet<WorkoutSet> WorkoutSets { get; set; }
    public DbSet<PersonalRecord> PersonalRecords { get; set; }
    public DbSet<Meal> Meals { get; set; }
    public DbSet<FoodItem> FoodItems { get; set; }
    public DbSet<CustomFood> CustomFoods { get; set; }
    public DbSet<FoodLog> FoodLogs { get; set; }
    public DbSet<WaterLog> WaterLogs { get; set; }
    public DbSet<DailyActivity> DailyActivities { get; set; }
    public DbSet<Measurement> Measurements { get; set; }
    public DbSet<ProgressPhoto> ProgressPhotos { get; set; }
    public DbSet<AIConversation> AIConversations { get; set; }
    public DbSet<AIChatMessage> AIChatMessages { get; set; }
    public DbSet<Notification> Notifications { get; set; }
    public DbSet<UserPreference> UserPreferences { get; set; }
    public DbSet<ConnectedHealthSource> ConnectedHealthSources { get; set; }
    public DbSet<SleepLog> SleepLogs { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            ConfigureAuditableEntity(entityType);
        }

        ConfigureUsers(modelBuilder);
        ConfigureUserProfiles(modelBuilder);
        ConfigureExercises(modelBuilder);
        ConfigureWorkoutPlans(modelBuilder);
        ConfigureMealsAndFoodLogs(modelBuilder);
        ConfigureWaterLogs(modelBuilder);
        ConfigureDailyActivities(modelBuilder);
        ConfigureMeasurements(modelBuilder);
        ConfigureProgressPhotos(modelBuilder);
        ConfigureAIConversations(modelBuilder);
        ConfigureNotifications(modelBuilder);
        ConfigureUserPreferences(modelBuilder);
        ConfigureConnectedHealthSources(modelBuilder);
        ConfigureSleepLogs(modelBuilder);
    }

    private static void ConfigureAuditableEntity(object entityType)
    {
    }

    public class FitForgeDbContextFactory : IDesignTimeDbContextFactory<FitForgeDbContext>
    {
        public FitForgeDbContext CreateDbContext(string[] args)
        {
            var optionsBuilder = new DbContextOptionsBuilder<FitForgeDbContext>();
            optionsBuilder.UseSqlite("Data Source=fitforge.db");

            return new FitForgeDbContext(optionsBuilder.Options);
        }
    }

    private void ConfigureUsers(ModelBuilder modelBuilder)
    {
        var user = modelBuilder.Entity<User>();
        user.HasIndex(u => u.Email).IsUnique();
        user.Property(u => u.Email).IsRequired();

        var rt = modelBuilder.Entity<RefreshToken>();
        rt.HasIndex(r => r.Token).IsUnique();
        rt.HasOne(r => r.User).WithMany(u => u.RefreshTokens).HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.Cascade);
    }

    private void ConfigureUserProfiles(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<UserProfile>()
            .HasOne(p => p.User)
            .WithOne(u => u.UserProfile)
            .HasForeignKey<UserProfile>(p => p.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
    private void ConfigureExercises(ModelBuilder modelBuilder)
    {
        var entity = modelBuilder.Entity<ExerciseMuscle>();
        entity.HasKey(e => e.ExerciseMuscleId);
        entity.HasOne(e => e.Exercise).WithMany(e => e.ExerciseMuscles).HasForeignKey(e => e.ExerciseId);
        entity.Property(e => e.MuscleGroup).HasConversion<int>();
    }
    private void ConfigureWorkoutPlans(ModelBuilder modelBuilder)
    {
        var plan = modelBuilder.Entity<WorkoutPlan>();
        plan.HasOne(p => p.User)
            .WithMany()
            .HasForeignKey(p => p.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        plan.HasIndex(p => new { p.UserId, p.IsActive });

        var day = modelBuilder.Entity<WorkoutDay>();
        day.HasOne(d => d.WorkoutPlan)
            .WithMany(p => p.WorkoutDays)
            .HasForeignKey(d => d.WorkoutPlanId)
            .OnDelete(DeleteBehavior.Cascade);

        var we = modelBuilder.Entity<WorkoutExercise>();
        we.HasOne(x => x.WorkoutDay)
            .WithMany(d => d.WorkoutExercises)
            .HasForeignKey(x => x.WorkoutDayId)
            .OnDelete(DeleteBehavior.Cascade);
        we.HasOne(x => x.Exercise)
            .WithMany(e => e.WorkoutExercises)
            .HasForeignKey(x => x.ExerciseId)
            .OnDelete(DeleteBehavior.Restrict);
    }

    private void ConfigureMealsAndFoodLogs(ModelBuilder modelBuilder)
    {
        var foodItem = modelBuilder.Entity<FoodItem>();
        foodItem.Property(f => f.Barcode).HasMaxLength(64);
        foodItem.HasIndex(f => f.Barcode);

        var entity = modelBuilder.Entity<FoodLog>();
        entity.HasOne(f => f.FoodItem).WithMany(i => i.FoodLogs).HasForeignKey(f => f.FoodItemId).IsRequired(false);
        entity.HasOne(f => f.CustomFood).WithMany(c => c.FoodLogs).HasForeignKey(f => f.CustomFoodId).IsRequired(false);
        entity.HasIndex(f => new { f.UserId, f.LogDate });
        entity.HasIndex(f => new { f.UserId, f.CreatedOn });
    }

    private void ConfigureWaterLogs(ModelBuilder modelBuilder)
    {
        var entity = modelBuilder.Entity<WaterLog>();
        entity.HasOne(w => w.User)
            .WithMany(u => u.WaterLogs)
            .HasForeignKey(w => w.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        entity.HasIndex(w => new { w.UserId, w.LogDate });
    }

    private void ConfigureDailyActivities(ModelBuilder modelBuilder)
    {
        var entity = modelBuilder.Entity<DailyActivity>();
        entity.HasOne(a => a.User)
            .WithMany()
            .HasForeignKey(a => a.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        entity.HasIndex(a => new { a.UserId, a.Date }).IsUnique();
    }

    private void ConfigureMeasurements(ModelBuilder modelBuilder)
    {
        var entity = modelBuilder.Entity<Measurement>();
        entity.HasOne(m => m.User)
            .WithMany(u => u.Measurements)
            .HasForeignKey(m => m.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        entity.HasIndex(m => new { m.UserId, m.Type, m.MeasurementDate });
    }

    private void ConfigureProgressPhotos(ModelBuilder modelBuilder)
    {
        var entity = modelBuilder.Entity<ProgressPhoto>();
        entity.HasOne(p => p.User)
            .WithMany(u => u.ProgressPhotos)
            .HasForeignKey(p => p.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        entity.HasIndex(p => new { p.UserId, p.DateTaken });
    }

    private void ConfigureAIConversations(ModelBuilder modelBuilder)
    {
        var convo = modelBuilder.Entity<AIConversation>();
        convo.HasOne(c => c.User)
            .WithMany(u => u.AIConversations)
            .HasForeignKey(c => c.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        convo.HasIndex(c => new { c.UserId, c.IsDeleted });
        convo.HasQueryFilter(c => !c.IsDeleted);

        var msg = modelBuilder.Entity<AIChatMessage>();
        msg.HasOne(m => m.AIConversation)
            .WithMany(c => c.AIChatMessages)
            .HasForeignKey(m => m.AIConversationId)
            .OnDelete(DeleteBehavior.Cascade);
        msg.HasQueryFilter(m => !m.AIConversation.IsDeleted);
    }

    private void ConfigureNotifications(ModelBuilder modelBuilder)
    {
        var entity = modelBuilder.Entity<Notification>();
        entity.HasOne(n => n.User)
            .WithMany(u => u.Notifications)
            .HasForeignKey(n => n.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        entity.HasIndex(n => new { n.UserId, n.IsRead });
    }

    private void ConfigureUserPreferences(ModelBuilder modelBuilder)
    {
        var entity = modelBuilder.Entity<UserPreference>();
        entity.HasOne(p => p.User)
            .WithMany(u => u.UserPreferences)
            .HasForeignKey(p => p.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        entity.HasIndex(p => p.UserId);
    }

    private void ConfigureConnectedHealthSources(ModelBuilder modelBuilder)
    {
        var entity = modelBuilder.Entity<ConnectedHealthSource>();
        entity.HasOne(c => c.User)
            .WithMany(u => u.ConnectedHealthSources)
            .HasForeignKey(c => c.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        entity.HasIndex(c => new { c.UserId, c.SourceName });
    }

    private void ConfigureSleepLogs(ModelBuilder modelBuilder)
    {
        var entity = modelBuilder.Entity<SleepLog>();
        entity.HasKey(e => e.Id);
        entity.Property(e => e.HoursSlept).IsRequired();
        entity.Property(e => e.SleepDate).IsRequired();
        entity.HasOne(e => e.User).WithMany(u => u.SleepLogs).HasForeignKey(e => e.UserId);
    }
}