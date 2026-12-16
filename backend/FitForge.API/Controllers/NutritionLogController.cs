using FitForge.Application.Nutrition;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace FitForge.API.Controllers;

[ApiController]
[Route("api/nutrition")]
[Produces("application/json")]
[Authorize]
public class NutritionLogController : ControllerBase
{
    private readonly INutritionService _nutritionService;

    public NutritionLogController(INutritionService nutritionService)
    {
        _nutritionService = nutritionService;
    }

    [HttpGet("logs")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<ActionResult<DailyFoodLogsResponse>> GetLogs([FromQuery] string? date)
    {
        DateOnly? parsedDate = DateOnly.TryParse(date, out var parsed) ? parsed : null;
        var result = await _nutritionService.GetFoodLogsAsync(parsedDate);
        return Ok(result);
    }

    [HttpPost("logs")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<FoodLogEntryDto>> LogFood([FromBody] CreateFoodLogRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var created = await _nutritionService.LogFoodAsync(request);
        return Created("", created);
    }

    [HttpDelete("logs/{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteLog(int id)
    {
        var deleted = await _nutritionService.DeleteFoodLogAsync(id);
        return deleted ? NoContent() : NotFound(new { error = "Food log not found" });
    }

    [HttpGet("water")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<ActionResult<DailyWaterResponse>> GetWater([FromQuery] string? date)
    {
        DateOnly? parsedDate = DateOnly.TryParse(date, out var parsed) ? parsed : null;
        var result = await _nutritionService.GetWaterAsync(parsedDate);
        return Ok(result);
    }

    [HttpPost("water")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<DailyWaterResponse>> LogWater([FromBody] LogWaterRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var result = await _nutritionService.LogWaterAsync(request);
        return Ok(result);
    }

    [HttpGet("recipes")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<ActionResult<IEnumerable<RecipeDto>>> GetRecipes()
    {
        var recipes = await _nutritionService.GetRecipesAsync();
        return Ok(recipes);
    }

    [HttpPost("recipes")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<RecipeDto>> CreateRecipe([FromBody] CreateRecipeRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var created = await _nutritionService.CreateRecipeAsync(request);
        return Created("", created);
    }

    [HttpDelete("recipes/{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteRecipe(int id)
    {
        var deleted = await _nutritionService.DeleteRecipeAsync(id);
        return deleted ? NoContent() : NotFound(new { error = "Recipe not found" });
    }

    [HttpPost("scan-photo")]
    [EnableRateLimiting("vision")]
    [RequestSizeLimit(10_485_760)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<ScanMealPhotoResponse>> ScanMealPhoto(
        [FromBody] ScanMealPhotoRequest request,
        CancellationToken cancellationToken = default)
    {
        if (request == null)
            return BadRequest(new { error = "Scan payload is required." });

        if (!string.IsNullOrEmpty(request.ImageBase64) && request.ImageBase64.Length > 8 * 1024 * 1024)
            return BadRequest(new { error = "Image payload exceeds 8 MB limit." });

        if (!string.IsNullOrWhiteSpace(request.MimeType))
        {
            var mime = request.MimeType.Trim().ToLowerInvariant();
            if (mime != "image/jpeg" && mime != "image/jpg" && mime != "image/png" && mime != "image/webp")
                return BadRequest(new { error = "Unsupported image mimeType. Use image/jpeg, image/png, or image/webp." });
        }

        if (!string.IsNullOrWhiteSpace(request.ImageBase64))
        {
            var rawImg = request.ImageBase64.Trim();
            if (rawImg.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
            {
                var commaIdx = rawImg.IndexOf(',');
                var header = commaIdx > 0 ? rawImg[..commaIdx].ToLowerInvariant() : string.Empty;
                if (commaIdx <= 0 ||
                    !(header.StartsWith("data:image/jpeg;base64") ||
                      header.StartsWith("data:image/jpg;base64") ||
                      header.StartsWith("data:image/png;base64") ||
                      header.StartsWith("data:image/webp;base64")))
                {
                    return BadRequest(new { error = "Invalid image data URI." });
                }
                rawImg = rawImg[(commaIdx + 1)..];
            }

            if (!IsValidBase64Payload(rawImg))
                return BadRequest(new { error = "ImageBase64 must be valid base64 image data." });
        }

        var result = await _nutritionService.ScanMealPhotoAsync(request, cancellationToken);
        return Ok(result);
    }

    private static bool IsValidBase64Payload(string base64)
    {
        if (string.IsNullOrWhiteSpace(base64)) return false;
        var clean = base64.Trim();
        var buffer = new byte[(clean.Length * 3) / 4 + 4];
        return Convert.TryFromBase64String(clean, buffer, out var bytesWritten) && bytesWritten > 0;
    }
}
