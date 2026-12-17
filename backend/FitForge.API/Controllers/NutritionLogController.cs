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

            if (!TryDecodeSupportedImage(rawImg, out var decodedFormat))
                return BadRequest(new { error = "ImageBase64 must be a valid JPEG, PNG, or WEBP image." });

            if (!string.IsNullOrWhiteSpace(request.MimeType))
            {
                var declaredMime = request.MimeType.Trim().ToLowerInvariant();
                var compatible = (declaredMime == "image/jpeg" || declaredMime == "image/jpg") && decodedFormat == "jpeg"
                    || declaredMime == "image/png" && decodedFormat == "png"
                    || declaredMime == "image/webp" && decodedFormat == "webp";
                if (!compatible)
                    return BadRequest(new { error = "Image bytes do not match the declared mimeType." });
            }
        }

        var result = await _nutritionService.ScanMealPhotoAsync(request, cancellationToken);
        return Ok(result);
    }

    private static bool TryDecodeSupportedImage(string base64, out string format)
    {
        format = string.Empty;
        if (string.IsNullOrWhiteSpace(base64)) return false;
        var clean = base64.Trim();
        var buffer = new byte[(clean.Length * 3) / 4 + 4];
        if (!Convert.TryFromBase64String(clean, buffer, out var bytesWritten) || bytesWritten < 4)
            return false;

        var span = buffer.AsSpan(0, bytesWritten);
        if (span.Length >= 3 && span[0] == 0xFF && span[1] == 0xD8 && span[2] == 0xFF)
        {
            format = "jpeg";
            return true;
        }

        if (span.Length >= 8 &&
            span[0] == 0x89 && span[1] == 0x50 && span[2] == 0x4E && span[3] == 0x47 &&
            span[4] == 0x0D && span[5] == 0x0A && span[6] == 0x1A && span[7] == 0x0A)
        {
            format = "png";
            return true;
        }

        if (span.Length >= 12 &&
            span[0] == (byte)'R' && span[1] == (byte)'I' && span[2] == (byte)'F' && span[3] == (byte)'F' &&
            span[8] == (byte)'W' && span[9] == (byte)'E' && span[10] == (byte)'B' && span[11] == (byte)'P')
        {
            format = "webp";
            return true;
        }

        return false;
    }
}
