using FitForge.Application.Nutrition;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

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
}
