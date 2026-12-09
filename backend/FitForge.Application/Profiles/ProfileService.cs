using System.Security.Claims;
using System.Text.Json;
using FitForge.Domain;
using FitForge.Infrastructure;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;

namespace FitForge.Application.Profiles;

public class ProfileService : IProfileService
{
    private readonly FitForgeDbContext _context;
    private readonly IHttpContextAccessor _httpContextAccessor;

    public ProfileService(FitForgeDbContext context, IHttpContextAccessor httpContextAccessor)
    {
        _context = context;
        _httpContextAccessor = httpContextAccessor;
    }

    private int GetCurrentUserId()
    {
        var raw = _httpContextAccessor.HttpContext?.User?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return int.TryParse(raw, out var id) ? id : 0;
    }

    public async Task<UserDto> GetCurrentProfileAsync()
    {
        var userId = GetCurrentUserId();
        var user = await _context.Users
            .AsNoTracking()
            .Include(u => u.UserProfile)
            .Include(u => u.UserPreferences)
            .FirstOrDefaultAsync(u => u.Id == userId);

        if (user == null)
            return new UserDto();

        var profile = user.UserProfile;
        var pref = user.UserPreferences.FirstOrDefault();
        var prefsList = new List<string>();
        if (!string.IsNullOrWhiteSpace(pref?.DietaryPreferences))
        {
            try
            {
                prefsList = JsonSerializer.Deserialize<List<string>>(pref.DietaryPreferences) ?? new List<string>();
            }
            catch
            {
                prefsList = pref.DietaryPreferences
                    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    .ToList();
            }
        }

        return new UserDto
        {
            Id = user.Id,
            Email = user.Email,
            FullName = user.FullName,
            ProfileImageUrl = user.ProfileImageUrl,
            IsEmailConfirmed = user.IsEmailConfirmed,
            HeightCm = profile?.Height,
            CurrentWeightKg = profile?.Weight,
            TargetWeightKg = profile?.TargetWeight,
            Age = profile?.Age,
            Gender = profile?.Gender,
            FitnessGoal = profile?.FitnessGoal,
            ActivityLevel = profile?.ActivityLevel,
            Bmi = profile?.BMI,
            Bmr = profile?.BMR,
            Tdee = profile?.TDEE,
            DailyCalories = profile?.DailyCalories,
            ProteinTargetG = profile?.ProteinTargetG,
            CarbsTargetG = profile?.CarbsTargetG,
            FatTargetG = profile?.FatTargetG,
            Notes = profile?.Notes,
            Preferences = prefsList,
            OnboardingCompleted = profile?.Height.HasValue == true && profile?.DailyCalories.HasValue == true
        };
    }

    public async Task UpdateProfileAsync(UpdateProfileRequest request)
    {
        var userId = GetCurrentUserId();
        if (userId <= 0)
            throw new UnauthorizedAccessException("User must be authenticated to update profile.");

        var user = await _context.Users
            .Include(u => u.UserProfile)
            .Include(u => u.UserPreferences)
            .FirstOrDefaultAsync(u => u.Id == userId);

        if (user == null)
            throw new KeyNotFoundException("User not found.");

        if (!string.IsNullOrWhiteSpace(request.FullName))
            user.FullName = request.FullName.Trim();
        if (request.ProfileImageUrl != null)
        {
            var imgTrimmed = request.ProfileImageUrl.Trim();
            if (imgTrimmed.Length > 0)
            {
                if (!Uri.TryCreate(imgTrimmed, UriKind.Absolute, out var parsedUri) ||
                    (parsedUri.Scheme != Uri.UriSchemeHttp && parsedUri.Scheme != Uri.UriSchemeHttps))
                {
                    throw new ArgumentException("ProfileImageUrl must use http or https scheme.");
                }
            }
            user.ProfileImageUrl = imgTrimmed;
        }
        user.LastModifiedOn = DateTime.UtcNow;

        var profile = user.UserProfile;
        if (profile == null)
        {
            profile = new UserProfile { UserId = user.Id };
            user.UserProfile = profile;
            _context.UserProfiles.Add(profile);
        }

        if (request.HeightCm.HasValue) profile.Height = request.HeightCm;
        if (request.CurrentWeightKg.HasValue) profile.Weight = request.CurrentWeightKg;
        if (request.TargetWeightKg.HasValue) profile.TargetWeight = request.TargetWeightKg;
        if (request.Age.HasValue) profile.Age = request.Age;
        if (!string.IsNullOrWhiteSpace(request.Gender)) profile.Gender = request.Gender;
        if (!string.IsNullOrWhiteSpace(request.FitnessGoal)) profile.FitnessGoal = request.FitnessGoal;
        if (!string.IsNullOrWhiteSpace(request.ActivityLevel)) profile.ActivityLevel = request.ActivityLevel;
        if (request.Bmi.HasValue) profile.BMI = request.Bmi;
        if (request.Bmr.HasValue) profile.BMR = request.Bmr;
        if (request.Tdee.HasValue) profile.TDEE = request.Tdee;
        if (request.DailyCalories.HasValue) profile.DailyCalories = request.DailyCalories;
        if (request.ProteinTargetG.HasValue) profile.ProteinTargetG = request.ProteinTargetG;
        if (request.CarbsTargetG.HasValue) profile.CarbsTargetG = request.CarbsTargetG;
        if (request.FatTargetG.HasValue) profile.FatTargetG = request.FatTargetG;
        if (!string.IsNullOrWhiteSpace(request.TimeZone)) profile.Timezone = request.TimeZone;
        if (request.Notes != null || request.Bio != null)
            profile.Notes = request.Notes ?? request.Bio;
        profile.LastModifiedOn = DateTime.UtcNow;

        if (request.Preferences != null)
        {
            var cleanedPrefs = request.Preferences
                .Where(x => !string.IsNullOrWhiteSpace(x))
                .Select(x => x.Trim())
                .Select(x => x.Length > 64 ? x[..64] : x)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .Take(30)
                .ToList();

            var pref = user.UserPreferences.FirstOrDefault();
            if (pref == null)
            {
                pref = new UserPreference
                {
                    UserId = user.Id,
                    MeasurementUnitPreference = "metric",
                    CurrencyPreference = "INR",
                    LanguageCode = "en-IN",
                };
                user.UserPreferences.Add(pref);
                _context.UserPreferences.Add(pref);
            }

            pref.DietaryPreferences = JsonSerializer.Serialize(cleanedPrefs);
            if (!string.IsNullOrWhiteSpace(request.TimeZone))
                pref.Timezone = request.TimeZone;
            pref.LastModifiedOn = DateTime.UtcNow;
        }

        if (request.CurrentWeightKg.HasValue && request.CurrentWeightKg.Value > 0)
        {
            var hasWeightEntry = await _context.Measurements
                .AnyAsync(m => m.UserId == user.Id && m.Type == "weight");
            if (!hasWeightEntry)
            {
                _context.Measurements.Add(new Measurement
                {
                    UserId = user.Id,
                    Type = "weight",
                    Value = Math.Round(request.CurrentWeightKg.Value, 1),
                    Unit = "kg",
                    MeasurementDate = DateTime.UtcNow
                });
            }
        }

        await _context.SaveChangesAsync();
    }
}
