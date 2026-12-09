using FitForge.Application.Exercises;
using FitForge.Domain;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FitForge.API.Controllers;

[ApiController]
[Route("api/exercises")]
[Produces("application/json")]
[Authorize]
public class ExercisesController : ControllerBase
{
    private readonly IExerciseService _exerciseService;

    public ExercisesController(IExerciseService exerciseService)
    {
        _exerciseService = exerciseService;
    }

    [HttpGet]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult<IEnumerable<ExerciseDto>> GetAll()
    {
        var exercises = _exerciseService.GetAllExercises();
        return Ok(exercises);
    }

    [HttpGet("category/{category}")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult<IEnumerable<ExerciseDto>> GetByCategory(string category)
    {
        var exercises = _exerciseService.GetExercisesByCategory(category);
        return Ok(exercises);
    }

    [HttpGet("{id}")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public ActionResult<ExerciseDto> GetById(int id)
    {
        var exercise = _exerciseService.GetExerciseById(id);

        if (exercise == null)
            return NotFound(new { error = "Exercise not found" });

        return Ok(exercise);
    }
}