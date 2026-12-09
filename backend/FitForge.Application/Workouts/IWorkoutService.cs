namespace FitForge.Application.Workouts;

public interface IWorkoutService
{
    IEnumerable<WorkoutPlanDto> GetPlans();
    Task<WorkoutSessionDto> CreateSessionAsync(CreateWorkoutSessionRequest request);
    Task<WorkoutSetDto> LogSetAsync(int sessionId, LogWorkoutSetRequest request);
    Task<bool> DeleteSetAsync(int setId);
    Task<WorkoutSessionDto?> CompleteSessionAsync(int sessionId);
    Task<IEnumerable<WorkoutSessionDto>> GetSessionsAsync(int limit = 20);
    WorkoutSessionDto? GetSession(int sessionId);
    Task<WorkoutProgressResponseDto> GetWeeklyProgressAsync(int weeks = 6);
    Task<WorkoutProgressResponseDto> LogBaselineAsync(LogWeeklyBaselineRequest request);
    Task<IEnumerable<WorkoutSplitDto>> GetSplitsAsync();
    Task<WorkoutSplitDto> CreateSplitAsync(CreateSplitRequest request);
    Task<WorkoutSplitDto?> UpdateSplitAsync(int id, CreateSplitRequest request);
    Task<bool> DeleteSplitAsync(int id);
}
