using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using FitForge.Application.Common;
using FitForge.Domain;
using FitForge.Infrastructure;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FitForge.API.Controllers;

[ApiController]
[Route("api/activity")]
[Produces("application/json")]
[Authorize]
public class ActivityController : ControllerBase
{
    private readonly FitForgeDbContext _context;
    private const int DefaultStepGoal = 10000;

    public ActivityController(FitForgeDbContext context)
    {
        _context = context;
    }

    public record UpdateStepsRequest([Range(0, 200000)] int? Steps, [Range(-50000, 100000)] int? DeltaSteps, [MaxLength(32)] string? Date);

    private int GetAuthenticatedUserId()
    {
        var raw = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!int.TryParse(raw, out var id) || id <= 0)
            throw new UnauthorizedAccessException("User must be authenticated.");
        return id;
    }

    private async Task<DateOnly> ResolveTargetDateAsync(int userId, string? dateText)
    {
        if (DateOnly.TryParse(dateText, out var parsed))
            return parsed;

        var tz = await _context.UserProfiles
            .AsNoTracking()
            .Where(p => p.UserId == userId)
            .Select(p => p.Timezone)
            .FirstOrDefaultAsync();
        return TimeZoneHelper.GetUserToday(tz);
    }

    [HttpGet("steps")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSteps([FromQuery] string? date)
    {
        var userId = GetAuthenticatedUserId();
        var targetDate = await ResolveTargetDateAsync(userId, date);
        var startUtc = targetDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var endUtc = startUtc.AddDays(1);

        var activity = await _context.DailyActivities
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.UserId == userId && a.Date >= startUtc && a.Date < endUtc);

        var steps = activity?.Steps ?? 0;
        return Ok(new
        {
            date = targetDate.ToString("yyyy-MM-dd"),
            steps,
            goal = DefaultStepGoal,
            activeMinutes = activity?.ActiveMinutes ?? (steps / 100),
            caloriesBurned = activity?.CaloriesBurned ?? (int)Math.Round(steps * 0.04)
        });
    }

    [HttpPost("steps")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> UpsertSteps([FromBody] UpdateStepsRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var userId = GetAuthenticatedUserId();
        var targetDate = await ResolveTargetDateAsync(userId, request.Date);
        var startUtc = targetDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var endUtc = startUtc.AddDays(1);

        var activity = await _context.DailyActivities
            .FirstOrDefaultAsync(a => a.UserId == userId && a.Date >= startUtc && a.Date < endUtc);

        if (activity == null)
        {
            activity = new DailyActivity
            {
                UserId = userId,
                Date = startUtc,
                Steps = 0
            };
            _context.DailyActivities.Add(activity);
        }

        if (request.Steps.HasValue)
        {
            activity.Steps = Math.Max(0, request.Steps.Value);
        }
        else if (request.DeltaSteps.HasValue)
        {
            activity.Steps = Math.Max(0, activity.Steps + request.DeltaSteps.Value);
        }

        activity.ActiveMinutes = activity.Steps / 100;
        activity.CaloriesBurned = (int)Math.Round(activity.Steps * 0.04);
        activity.LastModifiedOn = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        return Ok(new
        {
            date = targetDate.ToString("yyyy-MM-dd"),
            steps = activity.Steps,
            goal = DefaultStepGoal,
            activeMinutes = activity.ActiveMinutes,
            caloriesBurned = activity.CaloriesBurned
        });
    }
}
