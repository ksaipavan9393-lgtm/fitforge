using System.Security.Claims;
using FitForge.Application.Common;
using FitForge.Domain;
using FitForge.Infrastructure;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;

namespace FitForge.Application.Workouts;

public class WorkoutService : IWorkoutService
{
    private readonly FitForgeDbContext _context;
    private readonly IHttpContextAccessor _httpContextAccessor;

    private static readonly string[] TargetMuscleGroups =
    {
        "Chest", "Back", "Shoulders", "Biceps", "Triceps", "Legs", "Core"
    };

    public WorkoutService(FitForgeDbContext context, IHttpContextAccessor httpContextAccessor)
    {
        _context = context;
        _httpContextAccessor = httpContextAccessor;
    }

    private int GetAuthenticatedUserId()
    {
        var raw = _httpContextAccessor.HttpContext?.User?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!int.TryParse(raw, out var id) || id <= 0)
            throw new UnauthorizedAccessException("User must be authenticated.");
        return id;
    }

    private static double EstimateOneRepMax(double weightKg, int reps)
    {
        if (weightKg <= 0 || reps <= 0) return 0;
        if (reps == 1) return Math.Round(weightKg, 1);
        return Math.Round(weightKg * (1.0 + reps / 30.0), 1);
    }

    private async Task<string?> GetUserTimeZoneIdAsync(int userId)
    {
        return await _context.UserProfiles
            .AsNoTracking()
            .Where(p => p.UserId == userId)
            .Select(p => p.Timezone)
            .FirstOrDefaultAsync();
    }

    private static string MapMuscleGroup(string? category)
    {
        var normalized = (category ?? string.Empty).Trim().ToLowerInvariant();
        return normalized switch
        {
            "chest" => "Chest",
            "back" => "Back",
            "shoulders" => "Shoulders",
            "biceps" => "Biceps",
            "triceps" => "Triceps",
            "legs" or "glutes" or "calves" => "Legs",
            "abs" or "core" => "Core",
            _ => "Core"
        };
    }

    private static NextSessionTargetDto ComputeDoubleProgression(
        string? category,
        double topWeightKg,
        int topReps)
    {
        if (topWeightKg <= 0 && topReps <= 0)
        {
            return new NextSessionTargetDto
            {
                WeightKg = 20,
                Reps = 8,
                Recommendation = "Log a baseline working set to generate your progressive overload target."
            };
        }

        var isIsolation = (category ?? string.Empty).Trim().ToLowerInvariant() is
            "biceps" or "triceps" or "shoulders" or "abs";
        var increment = isIsolation ? 1.25 : 2.5;

        if (topReps >= 12)
        {
            var nextWeight = Math.Round(topWeightKg + increment, 2);
            return new NextSessionTargetDto
            {
                WeightKg = nextWeight,
                Reps = 8,
                Recommendation = $"Top reps hit {topReps}+ at {topWeightKg:0.##} kg. Increase to {nextWeight:0.##} kg for 8-10 reps next session."
            };
        }

        var nextReps = Math.Min(12, topReps + 2);
        return new NextSessionTargetDto
        {
            WeightKg = topWeightKg,
            Reps = nextReps,
            Recommendation = $"Hold {topWeightKg:0.##} kg and push top set from {topReps} to {nextReps} reps next session."
        };
    }

    private async Task RecordPersonalRecordsIfBeatenAsync(int userId, Exercise exercise, double weightKg, int reps)
    {
        var new1Rm = EstimateOneRepMax(weightKg, reps);
        var existingWeightPr = await _context.PersonalRecords
            .FirstOrDefaultAsync(p => p.UserId == userId && p.ExerciseName == exercise.Name && p.Type == "weight");

        if (existingWeightPr == null)
        {
            _context.PersonalRecords.Add(new PersonalRecord
            {
                UserId = userId,
                ExerciseName = exercise.Name,
                Title = $"{exercise.Name} Max Weight",
                Value = weightKg,
                Unit = "kg",
                Type = "weight"
            });
        }
        else if (weightKg > existingWeightPr.Value)
        {
            existingWeightPr.Value = weightKg;
            existingWeightPr.LastModifiedOn = DateTime.UtcNow;
        }

        var existing1RmPr = await _context.PersonalRecords
            .FirstOrDefaultAsync(p => p.UserId == userId && p.ExerciseName == exercise.Name && p.Type == "estimated_1rm");

        if (existing1RmPr == null)
        {
            _context.PersonalRecords.Add(new PersonalRecord
            {
                UserId = userId,
                ExerciseName = exercise.Name,
                Title = $"{exercise.Name} Est. 1RM",
                Value = new1Rm,
                Unit = "kg",
                Type = "estimated_1rm"
            });
        }
        else if (new1Rm > existing1RmPr.Value)
        {
            existing1RmPr.Value = new1Rm;
            existing1RmPr.LastModifiedOn = DateTime.UtcNow;
        }
    }

    public IEnumerable<WorkoutPlanDto> GetPlans()
    {
        var userId = GetAuthenticatedUserId();
        return _context.WorkoutPlans
            .AsNoTracking()
            .Where(p => p.UserId == userId)
            .Select(p => new WorkoutPlanDto
            {
                Id = p.Id,
                Name = p.Name,
                Description = p.Description ?? string.Empty,
                Category = p.TargetGoal ?? p.PlanType ?? string.Empty,
                EstimatedDuration = p.DurationPerSession,
                ExerciseCount = p.WorkoutDays.SelectMany(d => d.WorkoutExercises).Count()
            })
            .ToList();
    }

    public async Task<WorkoutSessionDto> CreateSessionAsync(CreateWorkoutSessionRequest request)
    {
        var userId = GetAuthenticatedUserId();
        var session = new WorkoutSession
        {
            UserId = userId,
            Notes = string.IsNullOrWhiteSpace(request.Name) ? "Workout Session" : request.Name.Trim(),
            StartTime = DateTime.UtcNow,
            Duration = 0
        };

        _context.WorkoutSessions.Add(session);
        await _context.SaveChangesAsync();

        return new WorkoutSessionDto
        {
            Id = session.Id,
            Name = session.Notes ?? "Workout Session",
            Date = session.StartTime,
            Status = session.EndTime.HasValue ? "Completed" : "Active",
            Sets = new List<WorkoutSetDto>()
        };
    }

    public async Task<WorkoutSetDto> LogSetAsync(int sessionId, LogWorkoutSetRequest request)
    {
        var userId = GetAuthenticatedUserId();
        var session = await _context.WorkoutSessions
            .FirstOrDefaultAsync(s => s.Id == sessionId && s.UserId == userId);

        if (session == null)
            throw new KeyNotFoundException($"Workout session {sessionId} not found.");

        var exercise = await _context.Exercises.AsNoTracking()
            .FirstOrDefaultAsync(e => e.Id == request.ExerciseId);
        if (exercise == null)
            throw new KeyNotFoundException($"Exercise {request.ExerciseId} not found.");

        var priorMaxWeight = await _context.WorkoutSets
            .Where(ws => ws.ExerciseId == request.ExerciseId && ws.WorkoutSession.UserId == userId)
            .Select(ws => (double?)ws.Weight)
            .MaxAsync() ?? 0;

        var weightDouble = (double)request.Weight;
        var isPr = weightDouble > 0 && weightDouble > priorMaxWeight;
        double? parsedRpe = double.TryParse(request.RPE, out var rpeVal) &&
                            double.IsFinite(rpeVal) &&
                            rpeVal >= 0 &&
                            rpeVal <= 10
            ? rpeVal
            : null;

        var set = new WorkoutSet
        {
            WorkoutSessionId = sessionId,
            ExerciseId = request.ExerciseId,
            Reps = request.Reps,
            Weight = weightDouble,
            RPE = parsedRpe
        };

        _context.WorkoutSets.Add(set);
        session.TotalVolume = (session.TotalVolume ?? 0) + (weightDouble * request.Reps);
        session.LastModifiedOn = DateTime.UtcNow;

        await RecordPersonalRecordsIfBeatenAsync(userId, exercise, weightDouble, request.Reps);
        await _context.SaveChangesAsync();

        return new WorkoutSetDto
        {
            Id = set.Id,
            ExerciseId = set.ExerciseId,
            ExerciseName = exercise.Name,
            Reps = set.Reps,
            Weight = (decimal)set.Weight,
            RPE = request.RPE,
            IsPR = isPr
        };
    }

    public WorkoutSessionDto? GetSession(int sessionId)
    {
        var userId = GetAuthenticatedUserId();
        var session = _context.WorkoutSessions
            .AsNoTracking()
            .Include(s => s.WorkoutSets)
            .ThenInclude(ws => ws.Exercise)
            .FirstOrDefault(s => s.Id == sessionId && s.UserId == userId);

        if (session == null)
            return null;

        var sets = session.WorkoutSets.Select(ws => new WorkoutSetDto
        {
            Id = ws.Id,
            ExerciseId = ws.ExerciseId,
            ExerciseName = ws.Exercise?.Name ?? string.Empty,
            Reps = ws.Reps,
            Weight = (decimal)ws.Weight,
            RPE = ws.RPE?.ToString()
        }).ToList();

        return new WorkoutSessionDto
        {
            Id = session.Id,
            Name = session.Notes ?? "Workout Session",
            Date = session.StartTime,
            TotalSets = sets.Count,
            TotalReps = sets.Sum(s => s.Reps),
            TotalWeight = sets.Sum(s => s.Weight * s.Reps),
            Status = session.EndTime.HasValue ? "Completed" : "Active",
            Sets = sets
        };
    }

    public async Task<WorkoutProgressResponseDto> GetWeeklyProgressAsync(int weeks = 6)
    {
        var userId = GetAuthenticatedUserId();
        var clampedWeeks = Math.Clamp(weeks, 1, 24);
        var userTz = await GetUserTimeZoneIdAsync(userId);
        var currentMondayUtc = TimeZoneHelper.GetLocalMondayStartUtc(userTz, out var currentLocalMonday);
        var oldestLocalMonday = currentLocalMonday.AddDays(-7 * (clampedWeeks - 1));
        var windowStart = TimeZoneHelper.AddLocalDaysAsUtc(oldestLocalMonday, 0, userTz);

        var weekBuckets = Enumerable.Range(0, clampedWeeks)
            .Select(i =>
            {
                var localStart = oldestLocalMonday.AddDays(i * 7);
                var startUtc = TimeZoneHelper.AddLocalDaysAsUtc(localStart, 0, userTz);
                var endUtc = TimeZoneHelper.AddLocalDaysAsUtc(localStart, 7, userTz);
                var label = $"W{i + 1}";
                return (Start: startUtc, End: endUtc, Label: label, LocalStart: localStart);
            })
            .ToList();

        var setsInWindow = await _context.WorkoutSets
            .AsNoTracking()
            .Where(ws => ws.WorkoutSession.UserId == userId && ws.WorkoutSession.StartTime >= windowStart)
            .Select(ws => new
            {
                ws.ExerciseId,
                ExerciseName = ws.Exercise.Name,
                ExerciseCategory = ws.Exercise.Category,
                ws.Weight,
                ws.Reps,
                SessionStart = ws.WorkoutSession.StartTime
            })
            .ToListAsync();

        var weeklyVolume = new List<WeeklyTonnagePointDto>();
        double prevTonnage = 0;

        for (int i = 0; i < weekBuckets.Count; i++)
        {
            var bucket = weekBuckets[i];
            var bucketSets = setsInWindow
                .Where(s => s.SessionStart >= bucket.Start && s.SessionStart < bucket.End)
                .ToList();

            var tonnage = Math.Round(bucketSets.Sum(s => s.Weight * s.Reps), 1);
            var deltaKg = i == 0 ? 0 : Math.Round(tonnage - prevTonnage, 1);
            var deltaPct = i == 0 || prevTonnage <= 0 ? 0 : Math.Round(((tonnage - prevTonnage) / prevTonnage) * 100.0, 1);

            weeklyVolume.Add(new WeeklyTonnagePointDto
            {
                WeekLabel = bucket.Label,
                WeekStart = bucket.LocalStart.ToString("yyyy-MM-dd"),
                TotalTonnageKg = tonnage,
                TotalSets = bucketSets.Count,
                ChangeKg = deltaKg,
                DeltaPercent = deltaPct
            });

            prevTonnage = tonnage;
        }

        var currentBucket = weeklyVolume.Last();
        var prevBucket = weeklyVolume.Count > 1 ? weeklyVolume[^2] : null;
        var prevWeekTonnage = prevBucket?.TotalTonnageKg ?? 0;
        var overallChangeKg = Math.Round(currentBucket.TotalTonnageKg - prevWeekTonnage, 1);
        var overallChangePct = prevWeekTonnage <= 0
            ? 0
            : Math.Round((overallChangeKg / prevWeekTonnage) * 100.0, 1);

        var prAggregates = await _context.WorkoutSets
            .AsNoTracking()
            .Where(ws => ws.WorkoutSession.UserId == userId)
            .GroupBy(ws => new { ws.ExerciseId, ExerciseName = ws.Exercise.Name })
            .Select(g => new
            {
                g.Key.ExerciseId,
                g.Key.ExerciseName,
                MaxWeightKg = g.Max(ws => ws.Weight),
                Best1RM = g.Max(ws => ws.Reps == 1 ? ws.Weight : ws.Weight * (1.0 + ws.Reps / 30.0)),
                BestSetVolumeKg = g.Max(ws => ws.Weight * ws.Reps)
            })
            .ToListAsync();

        var prByExercise = prAggregates.ToDictionary(x => x.ExerciseId);

        var exerciseProgress = setsInWindow
            .GroupBy(s => new { s.ExerciseId, s.ExerciseName, s.ExerciseCategory })
            .Select(group =>
            {
                var points = new List<ExerciseWeekPointDto>();
                double? prevActiveWeight = null;

                foreach (var bucket in weekBuckets)
                {
                    var wSets = group
                        .Where(s => s.SessionStart >= bucket.Start && s.SessionStart < bucket.End)
                        .ToList();
                    if (wSets.Count == 0)
                    {
                        points.Add(new ExerciseWeekPointDto
                        {
                            WeekLabel = bucket.Label,
                            WeekStart = bucket.LocalStart.ToString("yyyy-MM-dd")
                        });
                        continue;
                    }

                    var topSet = wSets
                        .OrderByDescending(s => s.Weight)
                        .ThenByDescending(s => s.Reps)
                        .First();

                    var topW = Math.Round(topSet.Weight, 2);
                    var deltaW = prevActiveWeight.HasValue ? Math.Round(topW - prevActiveWeight.Value, 2) : 0;
                    prevActiveWeight = topW;

                    points.Add(new ExerciseWeekPointDto
                    {
                        WeekLabel = bucket.Label,
                        WeekStart = bucket.LocalStart.ToString("yyyy-MM-dd"),
                        TopWeightKg = topW,
                        RepsAtTopWeight = topSet.Reps,
                        Estimated1RM = EstimateOneRepMax(topSet.Weight, topSet.Reps),
                        ExerciseVolumeKg = Math.Round(wSets.Sum(s => s.Weight * s.Reps), 1),
                        WeightDeltaKg = deltaW,
                        TotalSets = wSets.Count
                    });
                }

                var activePoints = points.Where(p => p.TotalSets > 0).ToList();
                var latest = activePoints.LastOrDefault();
                var prior = activePoints.Count > 1 ? activePoints[^2] : null;
                var topWeight = latest?.TopWeightKg ?? 0;
                var topReps = latest?.RepsAtTopWeight ?? 0;
                var weightDelta = prior != null ? Math.Round(topWeight - prior.TopWeightKg, 2) : 0;

                prByExercise.TryGetValue(group.Key.ExerciseId, out var agg);
                var exPrs = new ExercisePersonalRecordsDto
                {
                    MaxWeightKg = agg != null ? Math.Round(agg.MaxWeightKg, 2) : 0,
                    Best1RM = agg != null ? Math.Round(agg.Best1RM, 1) : 0,
                    BestSetVolumeKg = agg != null ? Math.Round(agg.BestSetVolumeKg, 1) : 0
                };

                return new ExerciseProgressDto
                {
                    ExerciseId = group.Key.ExerciseId,
                    ExerciseName = group.Key.ExerciseName,
                    MuscleGroup = MapMuscleGroup(group.Key.ExerciseCategory),
                    CurrentTopWeightKg = topWeight,
                    WeightDeltaKg = weightDelta,
                    CurrentEstimated1RM = latest?.Estimated1RM ?? 0,
                    NextSessionTarget = ComputeDoubleProgression(group.Key.ExerciseCategory, topWeight, topReps),
                    PersonalRecords = exPrs,
                    WeeklyPoints = points
                };
            })
            .OrderByDescending(e => e.CurrentEstimated1RM)
            .ToList();

        var currentWeekEnd = TimeZoneHelper.AddLocalDaysAsUtc(currentLocalMonday, 7, userTz);
        var currentWeekSets = setsInWindow
            .Where(s => s.SessionStart >= currentMondayUtc && s.SessionStart < currentWeekEnd)
            .ToList();

        var muscleGroupSets = TargetMuscleGroups.Select(mg =>
        {
            var count = currentWeekSets.Count(s => MapMuscleGroup(s.ExerciseCategory) == mg);
            var status = count < 10 ? "below" : (count > 20 ? "high" : "optimal");
            return new MuscleGroupVolumeDto
            {
                MuscleGroup = mg,
                WorkingSets = count,
                TargetMin = 10,
                TargetMax = 20,
                Status = status
            };
        }).ToList();

        PersonalRecordSummaryDto? heaviest = null;
        PersonalRecordSummaryDto? bestVol = null;
        PersonalRecordSummaryDto? best1Rm = null;

        if (prAggregates.Count > 0)
        {
            var maxW = prAggregates.OrderByDescending(s => s.MaxWeightKg).First();
            heaviest = new PersonalRecordSummaryDto
            {
                ExerciseName = maxW.ExerciseName,
                Value = Math.Round(maxW.MaxWeightKg, 2),
                Unit = "kg",
                Type = "Heaviest Weight"
            };

            var maxVol = prAggregates.OrderByDescending(s => s.BestSetVolumeKg).First();
            bestVol = new PersonalRecordSummaryDto
            {
                ExerciseName = maxVol.ExerciseName,
                Value = Math.Round(maxVol.BestSetVolumeKg, 1),
                Unit = "kg",
                Type = "Best Volume Set"
            };

            var max1Rm = prAggregates.OrderByDescending(s => s.Best1RM).First();
            best1Rm = new PersonalRecordSummaryDto
            {
                ExerciseName = max1Rm.ExerciseName,
                Value = Math.Round(max1Rm.Best1RM, 1),
                Unit = "kg",
                Type = "Best Est. 1RM"
            };
        }

        return new WorkoutProgressResponseDto
        {
            CurrentWeekTonnageKg = currentBucket.TotalTonnageKg,
            PreviousWeekTonnageKg = prevWeekTonnage,
            TonnageChangeKg = overallChangeKg,
            TonnageChangePct = overallChangePct,
            CurrentWeekSets = currentBucket.TotalSets,
            WeeklyVolume = weeklyVolume,
            ExerciseProgress = exerciseProgress,
            MuscleGroupSets = muscleGroupSets,
            HeaviestWeight = heaviest,
            BestVolumeSet = bestVol,
            BestEstimated1Rm = best1Rm
        };
    }

    public async Task<WorkoutProgressResponseDto> LogBaselineAsync(LogWeeklyBaselineRequest request)
    {
        if (!double.IsFinite(request.WeightKg) || request.WeightKg < 0)
            throw new ArgumentException("WeightKg must be a finite non-negative number.");

        var userId = GetAuthenticatedUserId();
        var exercise = await _context.Exercises.AsNoTracking()
            .FirstOrDefaultAsync(e => e.Id == request.ExerciseId);

        if (exercise == null)
            throw new KeyNotFoundException($"Exercise {request.ExerciseId} not found.");

        var sessionTime = DateTime.TryParse(request.Date, out var parsedDate)
            ? DateTime.SpecifyKind(parsedDate.Date.AddHours(12), DateTimeKind.Utc)
            : DateTime.UtcNow;

        var setsCount = Math.Clamp(request.SetsCount, 1, 20);
        var tonnage = request.WeightKg * request.Reps * setsCount;

        var session = new WorkoutSession
        {
            UserId = userId,
            Notes = string.IsNullOrWhiteSpace(request.Notes)
                ? $"{exercise.Name} Baseline"
                : request.Notes.Trim(),
            StartTime = sessionTime,
            EndTime = sessionTime.AddMinutes(30),
            Duration = 30,
            TotalVolume = tonnage,
            CreatedOn = sessionTime
        };

        _context.WorkoutSessions.Add(session);
        await _context.SaveChangesAsync();

        for (int i = 0; i < setsCount; i++)
        {
            _context.WorkoutSets.Add(new WorkoutSet
            {
                WorkoutSessionId = session.Id,
                ExerciseId = exercise.Id,
                Weight = request.WeightKg,
                Reps = request.Reps,
                CreatedOn = sessionTime
            });
        }

        await RecordPersonalRecordsIfBeatenAsync(userId, exercise, request.WeightKg, request.Reps);
        await _context.SaveChangesAsync();

        return await GetWeeklyProgressAsync(6);
    }

    private static readonly (string Day, string Focus, bool IsRest, string[] Exercises)[] HybridPresetTemplate =
    {
        ("Mon", "Pull", false, new[] { "Chest-Supported V-Grip T-Bar Row", "Lat Pulldown", "Seated Cable Row", "Rope Face Pull", "Bayesian Curl" }),
        ("Tue", "Push", false, new[] { "Incline Dumbbell Press", "Barbell Bench Press", "Overhead Dumbbell Press", "Dumbbell Lateral Raise", "Tricep Rope Pushdown" }),
        ("Wed", "Legs & Core", false, new[] { "Machine Squat", "Romanian Deadlift", "Leg Extension", "Seated Leg Curl", "Standing Calf Raise", "Hanging Leg Raise" }),
        ("Thu", "Rest", true, Array.Empty<string>()),
        ("Fri", "Chest & Back", false, new[] { "Incline Barbell Press", "Cable Chest Fly", "Pull-Ups", "Single-Arm Dumbbell Row" }),
        ("Sat", "Arms & Shoulders", false, new[] { "Barbell Overhead Press", "Cable Lateral Raise", "EZ-Bar Preacher Curl", "Hammer Curl", "Overhead Cable Tricep Extension", "EZ-Bar Skull Crushers" }),
        ("Sun", "Rest", true, Array.Empty<string>())
    };

    public async Task<IEnumerable<WorkoutSplitDto>> GetSplitsAsync()
    {
        var userId = GetAuthenticatedUserId();
        var allExercises = await _context.Exercises.AsNoTracking().ToListAsync();
        var byId = allExercises.ToDictionary(e => e.Id);
        var byName = allExercises
            .GroupBy(e => e.Name, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

        var userTz = await GetUserTimeZoneIdAsync(userId);
        var currentMonday = TimeZoneHelper.GetLocalMondayStartUtc(userTz, out _);
        var userSets = await _context.WorkoutSets
            .AsNoTracking()
            .Include(ws => ws.WorkoutSession)
            .Where(ws => ws.WorkoutSession.UserId == userId)
            .OrderByDescending(ws => ws.WorkoutSession.StartTime)
            .ToListAsync();

        WorkoutSplitExerciseDto EnrichExercise(Exercise ex, int sets, int reps, double? startingWeight)
        {
            var exSets = userSets.Where(s => s.ExerciseId == ex.Id).ToList();
            var latestSet = exSets.FirstOrDefault();
            var lastW = latestSet?.Weight ?? (startingWeight ?? 20);
            var lastR = latestSet?.Reps ?? reps;
            var weekTonnage = Math.Round(
                exSets.Where(s => s.WorkoutSession.StartTime >= currentMonday).Sum(s => s.Weight * s.Reps),
                1
            );

            return new WorkoutSplitExerciseDto
            {
                ExerciseId = ex.Id,
                ExerciseName = ex.Name,
                Category = ex.Category,
                TargetSets = sets,
                TargetReps = reps,
                StartingWeightKg = startingWeight ?? lastW,
                LastWeightKg = latestSet?.Weight ?? 0,
                LastReps = latestSet?.Reps ?? 0,
                WeeklyTonnageKg = weekTonnage,
                NextTarget = latestSet != null
                    ? ComputeDoubleProgression(ex.Category, latestSet.Weight, latestSet.Reps)
                    : ComputeDoubleProgression(ex.Category, startingWeight ?? 0, 0)
            };
        }

        var splits = new List<WorkoutSplitDto>();

        var presetDays = HybridPresetTemplate.Select(tpl => new WorkoutSplitDayDto
        {
            DayName = tpl.Day,
            Focus = tpl.Focus,
            IsRestDay = tpl.IsRest,
            Exercises = tpl.Exercises
                .Where(name => byName.ContainsKey(name))
                .Select(name => EnrichExercise(byName[name], 3, 10, null))
                .ToList()
        }).ToList();

        splits.Add(new WorkoutSplitDto
        {
            Id = -1,
            Name = "5-Day Hybrid Split",
            Description = "Mon Pull · Tue Push · Wed Legs & Core · Thu Rest · Fri Chest & Back · Sat Arms & Shoulders",
            IsPreset = true,
            Days = presetDays
        });

        var customPlans = await _context.WorkoutPlans
            .AsNoTracking()
            .Include(p => p.WorkoutDays)
            .ThenInclude(d => d.WorkoutExercises)
            .Where(p => p.UserId == userId && p.IsActive)
            .OrderByDescending(p => p.CreatedOn)
            .ToListAsync();

        foreach (var plan in customPlans)
        {
            var days = plan.WorkoutDays
                .OrderBy(d => d.DisplayOrder)
                .Select(d => new WorkoutSplitDayDto
                {
                    DayName = d.DayName,
                    Focus = string.IsNullOrWhiteSpace(d.Notes) ? (d.WorkoutExercises.Count == 0 ? "Rest" : "Training") : d.Notes!,
                    IsRestDay = d.WorkoutExercises.Count == 0,
                    Exercises = d.WorkoutExercises
                        .Where(we => byId.ContainsKey(we.ExerciseId))
                        .Select(we => EnrichExercise(byId[we.ExerciseId], we.Sets > 0 ? we.Sets : 3, we.Reps > 0 ? we.Reps : 10, we.Weight))
                        .ToList()
                })
                .ToList();

            splits.Add(new WorkoutSplitDto
            {
                Id = plan.Id,
                Name = plan.Name,
                Description = plan.Description ?? "Custom user split",
                IsPreset = false,
                Days = days
            });
        }

        return splits;
    }

    public async Task<WorkoutSplitDto> CreateSplitAsync(CreateSplitRequest request)
    {
        var userId = GetAuthenticatedUserId();
        if (string.IsNullOrWhiteSpace(request.Name))
            throw new ArgumentException("Split name is required.");

        var allExercises = await _context.Exercises.AsNoTracking().ToDictionaryAsync(e => e.Id);

        var plan = new WorkoutPlan
        {
            UserId = userId,
            Name = request.Name.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? "Custom Workout Split" : request.Description.Trim(),
            PlanType = "custom",
            TargetGoal = "hypertrophy",
            DurationPerSession = 60,
            WeeksDuration = 6,
            DifficultyLevel = 2,
            IsActive = true
        };

        int order = 1;
        foreach (var dayReq in request.Days)
        {
            var day = new WorkoutDay
            {
                DayName = dayReq.DayName.Trim(),
                DisplayOrder = order++,
                Notes = string.IsNullOrWhiteSpace(dayReq.Focus) ? (dayReq.IsRestDay ? "Rest" : "Training") : dayReq.Focus.Trim()
            };

            if (!dayReq.IsRestDay && dayReq.Exercises != null)
            {
                foreach (var exReq in dayReq.Exercises)
                {
                    if (!allExercises.TryGetValue(exReq.ExerciseId, out var ex))
                        throw new KeyNotFoundException($"Exercise {exReq.ExerciseId} not found.");

                    day.WorkoutExercises.Add(new WorkoutExercise
                    {
                        ExerciseId = ex.Id,
                        ExerciseName = ex.Name,
                        Sets = Math.Clamp(exReq.Sets, 1, 12),
                        Reps = Math.Clamp(exReq.Reps, 1, 100),
                        Weight = exReq.Weight
                    });
                }
            }

            plan.WorkoutDays.Add(day);
        }

        _context.WorkoutPlans.Add(plan);
        await _context.SaveChangesAsync();

        var allSplits = await GetSplitsAsync();
        return allSplits.First(s => s.Id == plan.Id);
    }

    public async Task<bool> DeleteSetAsync(int setId)
    {
        var userId = GetAuthenticatedUserId();
        var set = await _context.WorkoutSets
            .Include(ws => ws.WorkoutSession)
            .FirstOrDefaultAsync(ws => ws.Id == setId && ws.WorkoutSession.UserId == userId);

        if (set == null)
            return false;

        if (set.WorkoutSession != null)
        {
            set.WorkoutSession.TotalVolume = Math.Max(0, (set.WorkoutSession.TotalVolume ?? 0) - (set.Weight * set.Reps));
            set.WorkoutSession.LastModifiedOn = DateTime.UtcNow;
        }

        _context.WorkoutSets.Remove(set);
        await _context.SaveChangesAsync();
        return true;
    }

    public async Task<WorkoutSessionDto?> CompleteSessionAsync(int sessionId)
    {
        var userId = GetAuthenticatedUserId();
        var session = await _context.WorkoutSessions
            .Include(s => s.WorkoutSets)
            .ThenInclude(ws => ws.Exercise)
            .FirstOrDefaultAsync(s => s.Id == sessionId && s.UserId == userId);

        if (session == null)
            return null;

        var endUtc = DateTime.UtcNow;
        session.EndTime = endUtc;
        session.Duration = Math.Max(1, (int)Math.Round((endUtc - session.StartTime).TotalMinutes));
        session.TotalVolume = Math.Round(session.WorkoutSets.Sum(ws => ws.Weight * ws.Reps), 1);
        session.LastModifiedOn = endUtc;
        await _context.SaveChangesAsync();

        var sets = session.WorkoutSets.Select(ws => new WorkoutSetDto
        {
            Id = ws.Id,
            ExerciseId = ws.ExerciseId,
            ExerciseName = ws.Exercise?.Name ?? string.Empty,
            Reps = ws.Reps,
            Weight = (decimal)ws.Weight,
            RPE = ws.RPE?.ToString()
        }).ToList();

        return new WorkoutSessionDto
        {
            Id = session.Id,
            Name = session.Notes ?? "Workout Session",
            Date = session.StartTime,
            EndTime = session.EndTime,
            DurationMinutes = session.Duration,
            TotalSets = sets.Count,
            TotalReps = sets.Sum(s => s.Reps),
            TotalWeight = sets.Sum(s => s.Weight * s.Reps),
            Status = "Completed",
            Sets = sets
        };
    }

    public async Task<IEnumerable<WorkoutSessionDto>> GetSessionsAsync(int limit = 20)
    {
        var userId = GetAuthenticatedUserId();
        var clamped = Math.Clamp(limit, 1, 100);
        var sessions = await _context.WorkoutSessions
            .AsNoTracking()
            .Include(s => s.WorkoutSets)
            .ThenInclude(ws => ws.Exercise)
            .Where(s => s.UserId == userId)
            .OrderByDescending(s => s.StartTime)
            .Take(clamped)
            .ToListAsync();

        return sessions.Select(session =>
        {
            var sets = session.WorkoutSets.Select(ws => new WorkoutSetDto
            {
                Id = ws.Id,
                ExerciseId = ws.ExerciseId,
                ExerciseName = ws.Exercise?.Name ?? string.Empty,
                Reps = ws.Reps,
                Weight = (decimal)ws.Weight,
                RPE = ws.RPE?.ToString()
            }).ToList();

            return new WorkoutSessionDto
            {
                Id = session.Id,
                Name = session.Notes ?? "Workout Session",
                Date = session.StartTime,
                EndTime = session.EndTime,
                DurationMinutes = session.Duration,
                TotalSets = sets.Count,
                TotalReps = sets.Sum(s => s.Reps),
                TotalWeight = sets.Sum(s => s.Weight * s.Reps),
                Status = session.EndTime.HasValue ? "Completed" : "Active",
                Sets = sets
            };
        }).ToList();
    }

    public async Task<WorkoutSplitDto?> UpdateSplitAsync(int id, CreateSplitRequest request)
    {
        if (id <= 0)
            throw new ArgumentException("Preset splits cannot be modified directly. Save a custom split instead.");

        var userId = GetAuthenticatedUserId();
        var plan = await _context.WorkoutPlans
            .Include(p => p.WorkoutDays)
            .ThenInclude(d => d.WorkoutExercises)
            .FirstOrDefaultAsync(p => p.Id == id && p.UserId == userId && p.IsActive);

        if (plan == null)
            return null;

        if (string.IsNullOrWhiteSpace(request.Name))
            throw new ArgumentException("Split name is required.");

        var allExercises = await _context.Exercises.AsNoTracking().ToDictionaryAsync(e => e.Id);

        plan.Name = request.Name.Trim();
        plan.Description = string.IsNullOrWhiteSpace(request.Description) ? "Custom Workout Split" : request.Description.Trim();
        plan.LastModifiedOn = DateTime.UtcNow;

        foreach (var existingDay in plan.WorkoutDays.ToList())
        {
            _context.WorkoutExercises.RemoveRange(existingDay.WorkoutExercises);
            _context.WorkoutDays.Remove(existingDay);
        }

        int order = 1;
        foreach (var dayReq in request.Days)
        {
            var day = new WorkoutDay
            {
                WorkoutPlanId = plan.Id,
                DayName = dayReq.DayName.Trim(),
                DisplayOrder = order++,
                Notes = string.IsNullOrWhiteSpace(dayReq.Focus) ? (dayReq.IsRestDay ? "Rest" : "Training") : dayReq.Focus.Trim()
            };

            if (!dayReq.IsRestDay && dayReq.Exercises != null)
            {
                foreach (var exReq in dayReq.Exercises)
                {
                    if (!allExercises.TryGetValue(exReq.ExerciseId, out var ex))
                        throw new KeyNotFoundException($"Exercise {exReq.ExerciseId} not found.");

                    day.WorkoutExercises.Add(new WorkoutExercise
                    {
                        ExerciseId = ex.Id,
                        ExerciseName = ex.Name,
                        Sets = Math.Clamp(exReq.Sets, 1, 12),
                        Reps = Math.Clamp(exReq.Reps, 1, 100),
                        Weight = exReq.Weight
                    });
                }
            }

            plan.WorkoutDays.Add(day);
        }

        await _context.SaveChangesAsync();
        var allSplits = await GetSplitsAsync();
        return allSplits.FirstOrDefault(s => s.Id == plan.Id);
    }

    public async Task<bool> DeleteSplitAsync(int id)
    {
        if (id <= 0)
            throw new ArgumentException("Preset splits cannot be deleted.");

        var userId = GetAuthenticatedUserId();
        var plan = await _context.WorkoutPlans
            .FirstOrDefaultAsync(p => p.Id == id && p.UserId == userId && p.IsActive);

        if (plan == null)
            return false;

        plan.IsActive = false;
        plan.LastModifiedOn = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return true;
    }
}
