using FitForge.Application.Workouts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FitForge.API.Controllers;

[ApiController]
[Route("api/workouts")]
[Produces("application/json")]
[Authorize]
public class WorkoutController : ControllerBase
{
    private readonly IWorkoutService _workoutService;

    public WorkoutController(IWorkoutService workoutService)
    {
        _workoutService = workoutService;
    }

    [HttpGet("plans")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult<IEnumerable<WorkoutPlanDto>> GetPlans()
    {
        var plans = _workoutService.GetPlans();
        return Ok(plans);
    }

    [HttpPost("sessions")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<WorkoutSessionDto>> StartSession([FromBody] CreateWorkoutSessionRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var session = await _workoutService.CreateSessionAsync(request);
        return CreatedAtAction(nameof(GetSession), new { sessionId = session.Id }, session);
    }

    [HttpPost("sessions/{sessionId}/sets")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<WorkoutSetDto>> LogSet(int sessionId, [FromBody] LogWorkoutSetRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var set = await _workoutService.LogSetAsync(sessionId, request);
        return CreatedAtAction(nameof(GetSession), new { sessionId = sessionId }, set);
    }

    [HttpGet("sessions/{sessionId}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public ActionResult<WorkoutSessionDto> GetSession(int sessionId)
    {
        var session = _workoutService.GetSession(sessionId);

        if (session == null)
            return NotFound(new { error = "Session not found" });

        return Ok(session);
    }

    [HttpGet("progress")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<ActionResult<WorkoutProgressResponseDto>> GetProgress([FromQuery] int weeks = 6)
    {
        var progress = await _workoutService.GetWeeklyProgressAsync(weeks);
        return Ok(progress);
    }

    [HttpPost("progress/baseline")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<WorkoutProgressResponseDto>> LogBaseline([FromBody] LogWeeklyBaselineRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var updated = await _workoutService.LogBaselineAsync(request);
        return Created("", updated);
    }

    [HttpGet("sessions")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<WorkoutSessionDto>>> GetSessions([FromQuery] int limit = 20)
    {
        var sessions = await _workoutService.GetSessionsAsync(limit);
        return Ok(sessions);
    }

    [HttpPost("sessions/{sessionId}/complete")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<WorkoutSessionDto>> CompleteSession(int sessionId)
    {
        var completed = await _workoutService.CompleteSessionAsync(sessionId);
        if (completed == null)
            return NotFound(new { error = "Session not found" });

        return Ok(completed);
    }

    [HttpDelete("sets/{setId}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteSet(int setId)
    {
        var deleted = await _workoutService.DeleteSetAsync(setId);
        return deleted ? NoContent() : NotFound(new { error = "Set not found" });
    }

    [HttpGet("splits")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<WorkoutSplitDto>>> GetSplits()
    {
        var splits = await _workoutService.GetSplitsAsync();
        return Ok(splits);
    }

    [HttpPost("splits")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<WorkoutSplitDto>> CreateSplit([FromBody] CreateSplitRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var created = await _workoutService.CreateSplitAsync(request);
        return Created("", created);
    }

    [HttpPut("splits/{id}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<WorkoutSplitDto>> UpdateSplit(int id, [FromBody] CreateSplitRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var updated = await _workoutService.UpdateSplitAsync(id, request);
        if (updated == null)
            return NotFound(new { error = "Split not found" });

        return Ok(updated);
    }

    [HttpDelete("splits/{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteSplit(int id)
    {
        var deleted = await _workoutService.DeleteSplitAsync(id);
        return deleted ? NoContent() : NotFound(new { error = "Split not found" });
    }
}
