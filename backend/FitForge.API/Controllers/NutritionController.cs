using System.Security.Claims;
using System.Text.RegularExpressions;
using FitForge.Application.Nutrition;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace FitForge.API.Controllers;

[ApiController]
[Route("api/nutrition")]
[Produces("application/json")]
[Authorize]
public class NutritionController : ControllerBase
{
    private readonly IFoodService _foodService;

    public NutritionController(IFoodService foodService)
    {
        _foodService = foodService;
    }

    private int? TryGetUserId()
    {
        var raw = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return int.TryParse(raw, out var id) && id > 0 ? id : null;
    }

    [HttpGet("foods")]
    [HttpGet("/api/foods")]
    [AllowAnonymous]
    [EnableRateLimiting("foods")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<IEnumerable<FoodItemDto>>> GetFoods(
        [FromQuery] string? q = null,
        [FromQuery] string? category = null,
        [FromQuery] int limit = 300,
        CancellationToken cancellationToken = default)
    {
        var foods = await _foodService.SearchFoodsAsync(q, category, TryGetUserId(), limit, cancellationToken);
        return Ok(foods);
    }

    [HttpPost("foods/custom")]
    [HttpPost("/api/foods/custom")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<FoodItemDto>> CreateCustomFood([FromBody] CreateCustomFoodRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var userId = TryGetUserId();
        if (!userId.HasValue)
            return Unauthorized(new { error = "Authentication required." });

        var created = await _foodService.CreateCustomFoodAsync(userId.Value, request);
        return Created("", created);
    }

    [HttpGet("foods/barcode/{barcode}")]
    [HttpGet("/api/foods/barcode/{barcode}")]
    [Authorize]
    [EnableRateLimiting("barcode")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetFoodByBarcode(string barcode, CancellationToken cancellationToken = default)
    {
        var normalized = (barcode ?? string.Empty).Trim();
        if (!Regex.IsMatch(normalized, @"^[A-Za-z0-9\-]{4,32}$"))
        {
            return BadRequest(new { error = "Barcode must be 4-32 alphanumeric characters." });
        }

        var food = await _foodService.LookupBarcodeAsync(normalized, TryGetUserId(), cancellationToken);
        if (food == null)
        {
            return NotFound(new
            {
                error = $"Barcode {normalized} was not found in SQLite or Open Food Facts.",
                barcode = normalized,
                manualEntry = new CreateCustomFoodRequest
                {
                    Barcode = normalized,
                    Name = string.Empty,
                    Category = "ingredient",
                    CaloriesPer100g = 0,
                    ProteinPer100g = 0,
                    CarbsPer100g = 0,
                    FatPer100g = 0,
                    ServingSizeDefault = 100
                }
            });
        }

        return Ok(food);
    }

    [HttpGet("foods/{name}")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public ActionResult<FoodItemDto> GetFoodByName(string name)
    {
        var food = _foodService.GetFoodByName(name, TryGetUserId());

        if (food == null)
            return NotFound(new { error = "Food not found" });

        return Ok(food);
    }

    [HttpGet("category/{category}")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult<IEnumerable<FoodItemDto>> GetFoodsByCategory(string category)
    {
        var foods = _foodService.GetFoodsByCategory(category);
        return Ok(foods);
    }
}
