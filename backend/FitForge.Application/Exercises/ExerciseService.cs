using FitForge.Domain;
using FitForge.Infrastructure;
using System;
using System.Collections.Generic;
using System.Linq;

namespace FitForge.Application.Exercises;

public class ExerciseService : IExerciseService
{
    private readonly FitForgeDbContext _context;

    public ExerciseService(FitForgeDbContext context)
    {
        _context = context;
    }

    public IEnumerable<ExerciseDto> GetAllExercises()
    {
        return _context.Exercises
            .Select(e => new ExerciseDto
            {
                Id = e.Id,
                Name = e.Name ?? "",
                Category = e.Category ?? "",
                Instructions = e.Instructions ?? "",
                SafetyConsiderations = e.SafetyConsiderations ?? "",
                Alternatives = e.Alternatives ?? "",
                TargetReps = e.TargetReps ?? "",
                TargetSets = e.TargetSets ?? ""
            })
            .ToList();
    }

    public IEnumerable<ExerciseDto> GetExercisesByCategory(string category)
    {
        return _context.Exercises
            .Where(e => e.Category == category)
            .Select(e => new ExerciseDto
            {
                Id = e.Id,
                Name = e.Name ?? "",
                Category = e.Category ?? "",
                Instructions = e.Instructions ?? "",
                SafetyConsiderations = e.SafetyConsiderations ?? "",
                Alternatives = e.Alternatives ?? "",
                TargetReps = e.TargetReps ?? "",
                TargetSets = e.TargetSets ?? ""
            })
            .ToList();
    }

    public ExerciseDto? GetExerciseById(int id)
    {
        return _context.Exercises
            .Where(e => e.Id == id)
            .Select(e => new ExerciseDto
            {
                Id = e.Id,
                Name = e.Name ?? "",
                Category = e.Category ?? "",
                Instructions = e.Instructions ?? "",
                SafetyConsiderations = e.SafetyConsiderations ?? "",
                Alternatives = e.Alternatives ?? "",
                TargetReps = e.TargetReps ?? "",
                TargetSets = e.TargetSets ?? ""
            })
            .FirstOrDefault();
    }
}