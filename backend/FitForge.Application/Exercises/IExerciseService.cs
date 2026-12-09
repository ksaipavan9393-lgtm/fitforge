using System.Collections.Generic;

namespace FitForge.Application.Exercises;

public interface IExerciseService
{
    IEnumerable<ExerciseDto> GetAllExercises();
    IEnumerable<ExerciseDto> GetExercisesByCategory(string category);
    ExerciseDto? GetExerciseById(int id);
}