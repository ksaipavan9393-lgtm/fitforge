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
[Route("api/measurements")]
[Produces("application/json")]
[Authorize]
public class MeasurementsController : ControllerBase
{
    private readonly FitForgeDbContext _context;

    public MeasurementsController(FitForgeDbContext context)
    {
        _context = context;
    }

    public record CreateMeasurementRequest(
        [MaxLength(40)] string? Type,
        [Range(1, 500)] double Value,
        [MaxLength(24)] string? Unit,
        [MaxLength(32)] string? Date);

    private int GetAuthenticatedUserId()
    {
        var raw = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!int.TryParse(raw, out var id) || id <= 0)
            throw new UnauthorizedAccessException("User must be authenticated.");
        return id;
    }

    [HttpGet]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetMeasurements([FromQuery] [MaxLength(40)] string type = "weight", [FromQuery] int limit = 30)
    {
        var userId = GetAuthenticatedUserId();
        var normalizedType = string.IsNullOrWhiteSpace(type) ? "weight" : type.Trim().ToLowerInvariant();
        var clampedLimit = Math.Clamp(limit, 1, 180);

        var entries = await _context.Measurements
            .AsNoTracking()
            .Where(m => m.UserId == userId && m.Type.ToLower() == normalizedType)
            .OrderByDescending(m => m.MeasurementDate)
            .Take(clampedLimit)
            .Select(m => new
            {
                id = m.Id,
                type = m.Type,
                value = m.Value,
                unit = m.Unit,
                date = m.MeasurementDate.ToString("yyyy-MM-dd")
            })
            .ToListAsync();

        entries.Reverse();

        var profile = await _context.UserProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId);

        double? latest = entries.Count > 0 ? entries[^1].value : profile?.Weight;
        double? start = entries.Count > 0 ? entries[0].value : profile?.Weight;
        double delta = latest.HasValue && start.HasValue ? Math.Round(latest.Value - start.Value, 1) : 0;

        return Ok(new
        {
            type = normalizedType,
            latestWeightKg = latest,
            startWeightKg = start,
            targetWeightKg = profile?.TargetWeight,
            deltaKg = delta,
            entries
        });
    }

    [HttpPost]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> CreateMeasurement([FromBody] CreateMeasurementRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var userId = GetAuthenticatedUserId();
        var normalizedType = string.IsNullOrWhiteSpace(request.Type) ? "weight" : request.Type.Trim().ToLowerInvariant();
        var unit = string.IsNullOrWhiteSpace(request.Unit)
            ? (normalizedType == "weight" ? "kg" : "cm")
            : request.Unit.Trim();

        var tz = await _context.UserProfiles
            .AsNoTracking()
            .Where(p => p.UserId == userId)
            .Select(p => p.Timezone)
            .FirstOrDefaultAsync();
        var userToday = TimeZoneHelper.GetUserToday(tz);
        var parsedDate = DateOnly.TryParse(request.Date, out var d)
            ? d
            : userToday;
        var timestamp = parsedDate == userToday
            ? DateTime.UtcNow
            : parsedDate.ToDateTime(TimeOnly.FromTimeSpan(TimeSpan.FromHours(8)), DateTimeKind.Utc);

        var measurement = new Measurement
        {
            UserId = userId,
            Type = normalizedType,
            Value = Math.Round(request.Value, 1),
            Unit = unit,
            MeasurementDate = timestamp,
            CreatedOn = timestamp
        };

        _context.Measurements.Add(measurement);

        if (normalizedType == "weight")
        {
            var profile = await _context.UserProfiles.FirstOrDefaultAsync(p => p.UserId == userId);
            if (profile != null)
            {
                profile.Weight = Math.Round(request.Value, 1);
                if (profile.Height.HasValue && profile.Height.Value > 0)
                {
                    var hM = profile.Height.Value / 100.0;
                    profile.BMI = Math.Round(profile.Weight.Value / (hM * hM), 1);
                }
                profile.LastModifiedOn = DateTime.UtcNow;
            }
        }

        await _context.SaveChangesAsync();

        return Created("", new
        {
            id = measurement.Id,
            type = measurement.Type,
            value = measurement.Value,
            unit = measurement.Unit,
            date = parsedDate.ToString("yyyy-MM-dd")
        });
    }
}
