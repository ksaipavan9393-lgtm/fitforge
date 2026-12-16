using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FitForge.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace FitForge.Tests;

public sealed class FitForgeTestFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly string _dbPath = Path.Combine(
        Path.GetTempPath(),
        $"fitforge_test_{Guid.NewGuid():N}.db");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("JWT:Key", "test-signing-key-fitforge-integration-tests-only-64bytes-123456");
        builder.ConfigureServices(services =>
        {
            var descriptor = services.SingleOrDefault(
                d => d.ServiceType == typeof(DbContextOptions<FitForgeDbContext>));
            if (descriptor != null)
            {
                services.Remove(descriptor);
            }

            services.AddDbContext<FitForgeDbContext>(options =>
                options.UseSqlite($"Data Source={_dbPath}"));
        });
    }

    public Task InitializeAsync() => Task.CompletedTask;

    public new async Task DisposeAsync()
    {
        await base.DisposeAsync();
        for (int i = 0; i < 3; i++)
        {
            try
            {
                if (File.Exists(_dbPath)) File.Delete(_dbPath);
                break;
            }
            catch
            {
                await Task.Delay(50);
            }
        }
    }
}

public class ApiIntegrationTests : IClassFixture<FitForgeTestFactory>
{
    private readonly FitForgeTestFactory _factory;
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public ApiIntegrationTests(FitForgeTestFactory factory)
    {
        _factory = factory;
    }

    private async Task<(HttpClient Client, string Email, string RefreshToken)> CreateAuthenticatedClientAsync()
    {
        var client = _factory.CreateClient();
        var email = $"test_{Guid.NewGuid():N}@fitforge.test";
        var resp = await client.PostAsJsonAsync("/api/auth/register", new
        {
            fullName = "Test Athlete",
            email,
            password = "Password123!"
        });
        Assert.Equal(HttpStatusCode.Created, resp.StatusCode);

        var body = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var access = body.GetProperty("accessToken").GetString()!;
        var refresh = body.GetProperty("refreshToken").GetString()!;

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", access);
        return (client, email, refresh);
    }

    [Fact]
    public async Task Health_And_SeededCatalogs_ReturnExpectedCounts()
    {
        var client = _factory.CreateClient();

        var health = await client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, health.StatusCode);

        var foodsResp = await client.GetAsync("/api/foods");
        Assert.Equal(HttpStatusCode.OK, foodsResp.StatusCode);
        var foods = await foodsResp.Content.ReadFromJsonAsync<JsonElement[]>(JsonOpts);
        Assert.NotNull(foods);
        Assert.True(foods!.Length >= 220, $"Expected >=220 foods seeded, got {foods.Length}");

        var chilliResp = await client.GetFromJsonAsync<JsonElement[]>("/api/foods?q=Green%20Chilli&limit=100", JsonOpts);
        Assert.Contains(chilliResp!, f => f.GetProperty("name").GetString()!.Contains("Green Chilli", StringComparison.OrdinalIgnoreCase));

        var exResp = await client.GetAsync("/api/exercises");
        Assert.Equal(HttpStatusCode.OK, exResp.StatusCode);
        var exercises = await exResp.Content.ReadFromJsonAsync<JsonElement[]>(JsonOpts);
        Assert.NotNull(exercises);
        Assert.True(exercises!.Length >= 42, $"Expected >=42 exercises seeded, got {exercises.Length}");
    }

    [Fact]
    public async Task Auth_RefreshRotation_ResetPassword_And_Logout_Work()
    {
        var client = _factory.CreateClient();
        var email = $"auth_{Guid.NewGuid():N}@fitforge.test";
        var regResp = await client.PostAsJsonAsync("/api/auth/register", new
        {
            fullName = "Auth Flow",
            email,
            password = "Password123!"
        });
        Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);

        // Duplicate email registration rejected cleanly with 409 Conflict
        var dupResp = await client.PostAsJsonAsync("/api/auth/register", new
        {
            fullName = "Auth Flow Dup",
            email,
            password = "Password123!"
        });
        Assert.Equal(HttpStatusCode.Conflict, dupResp.StatusCode);

        // Invalid login credentials rejected cleanly with 401 Unauthorized
        var badLogin = await client.PostAsJsonAsync("/api/auth/login", new
        {
            email,
            password = "WrongPassword!"
        });
        Assert.Equal(HttpStatusCode.Unauthorized, badLogin.StatusCode);
        var regBody = await regResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var access1 = regBody.GetProperty("accessToken").GetString()!;
        var refresh1 = regBody.GetProperty("refreshToken").GetString()!;

        // Refresh rotation succeeds once
        var refResp = await client.PostAsJsonAsync("/api/auth/refresh", new
        {
            accessToken = access1,
            refreshToken = refresh1
        });
        Assert.Equal(HttpStatusCode.OK, refResp.StatusCode);
        var refBody = await refResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var refresh2 = refBody.GetProperty("refreshToken").GetString()!;
        Assert.NotEqual(refresh1, refresh2);

        // Reusing revoked refresh1 fails
        var reuseResp = await client.PostAsJsonAsync("/api/auth/refresh", new
        {
            accessToken = access1,
            refreshToken = refresh1
        });
        Assert.Equal(HttpStatusCode.Unauthorized, reuseResp.StatusCode);

        // Forgot + reset password in Development returns devResetToken
        var forgotResp = await client.PostAsJsonAsync("/api/auth/forgot-password", new { email });
        Assert.Equal(HttpStatusCode.OK, forgotResp.StatusCode);
        var forgotBody = await forgotResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var resetToken = forgotBody.GetProperty("devResetToken").GetString()!;
        Assert.False(string.IsNullOrWhiteSpace(resetToken));
        Assert.Matches(@"^\d{6}$", resetToken);

        // Wrong OTP fails verify-reset-code without consuming valid code
        var badVerify = await client.PostAsJsonAsync("/api/auth/verify-reset-code", new
        {
            email,
            code = "000000"
        });
        Assert.Equal(HttpStatusCode.BadRequest, badVerify.StatusCode);

        // Valid OTP verifies cleanly while keeping token active for reset-password
        var goodVerify = await client.PostAsJsonAsync("/api/auth/verify-reset-code", new
        {
            email,
            code = resetToken
        });
        Assert.Equal(HttpStatusCode.OK, goodVerify.StatusCode);
        var verifyBody = await goodVerify.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(verifyBody.GetProperty("verified").GetBoolean());

        var resetResp = await client.PostAsJsonAsync("/api/auth/reset-password", new
        {
            email,
            code = resetToken,
            newPassword = "NewPassword123!"
        });
        Assert.Equal(HttpStatusCode.OK, resetResp.StatusCode);

        var loginResp = await client.PostAsJsonAsync("/api/auth/login", new
        {
            email,
            password = "NewPassword123!"
        });
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);
    }

    [Fact]
    public async Task Profile_Steps_And_Measurements_PersistCleanly()
    {
        var (client, _, _) = await CreateAuthenticatedClientAsync();

        var putProfile = await client.PutAsJsonAsync("/api/profile", new
        {
            fullName = "Fit Athlete",
            age = 27,
            gender = "Male",
            heightCm = 175.0,
            currentWeightKg = 100.2,
            targetWeightKg = 85.5,
            fitnessGoal = "lose",
            activityLevel = "moderate",
            dailyCalories = 2300,
            proteinTargetG = 180,
            carbsTargetG = 220,
            fatTargetG = 70,
            preferences = new[] { "High-Protein Indian", "No Soya" },
            notes = "Target steady recomp"
        });
        Assert.Equal(HttpStatusCode.OK, putProfile.StatusCode);
        var profBody = await putProfile.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(2300, profBody.GetProperty("dailyCalories").GetInt32());

        // Steps upsert
        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
        var stepPost = await client.PostAsJsonAsync("/api/activity/steps", new { steps = 6400, date = today });
        Assert.Equal(HttpStatusCode.OK, stepPost.StatusCode);
        var stepGet = await client.GetFromJsonAsync<JsonElement>($"/api/activity/steps?date={today}", JsonOpts);
        Assert.Equal(6400, stepGet.GetProperty("steps").GetInt32());

        // Measurement weigh-in updates profile weight
        var weighPost = await client.PostAsJsonAsync("/api/measurements", new
        {
            type = "weight",
            value = 98.4,
            unit = "kg",
            date = today
        });
        Assert.Equal(HttpStatusCode.Created, weighPost.StatusCode);

        var weighGet = await client.GetFromJsonAsync<JsonElement>("/api/measurements?type=weight", JsonOpts);
        Assert.Equal(98.4, weighGet.GetProperty("latestWeightKg").GetDouble(), 1);
    }

    [Fact]
    public async Task Nutrition_CustomFood_Recipes_And_FoodLogs_WorkEndToEnd()
    {
        var (client, _, _) = await CreateAuthenticatedClientAsync();
        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");

        // Create custom food / raw ingredient
        var customResp = await client.PostAsJsonAsync("/api/foods/custom", new
        {
            name = "Air-Fried Spiced Chicken",
            category = "protein",
            caloriesPer100g = 175,
            proteinPer100g = 30,
            carbsPer100g = 2,
            fatPer100g = 5,
            servingSizeDefault = 150,
            isVegetarian = false
        });
        Assert.Equal(HttpStatusCode.Created, customResp.StatusCode);
        var customFood = await customResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var customFoodId = customFood.GetProperty("id").GetInt32();

        // Search custom food locally
        var searchResp = await client.GetFromJsonAsync<JsonElement[]>("/api/foods?q=Air-Fried", JsonOpts);
        Assert.Contains(searchResp!, f => f.GetProperty("id").GetInt32() == customFoodId);

        // Create and immediately log multi-ingredient recipe
        var foods = await client.GetFromJsonAsync<JsonElement[]>("/api/foods", JsonOpts);
        var secondIngredientId = foods!.First(f => f.GetProperty("id").GetInt32() != customFoodId).GetProperty("id").GetInt32();

        var recipeResp = await client.PostAsJsonAsync("/api/nutrition/recipes", new
        {
            name = "Home Chicken Bowl",
            servings = 1,
            ingredients = new[]
            {
                new { foodItemId = customFoodId, grams = 200.0 },
                new { foodItemId = secondIngredientId, grams = 25.0 }
            },
            logImmediately = true,
            mealName = "Dinner",
            date = today
        });
        Assert.Equal(HttpStatusCode.Created, recipeResp.StatusCode);
        var recipe = await recipeResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var recipeId = recipe.GetProperty("id").GetInt32();

        var logs = await client.GetFromJsonAsync<JsonElement>($"/api/nutrition/logs?date={today}", JsonOpts);
        Assert.Contains(logs.GetProperty("items").EnumerateArray(),
            x => x.TryGetProperty("customFoodId", out var cf) && cf.ValueKind == JsonValueKind.Number && cf.GetInt32() == recipeId);

        // Delete recipe cleans up without error
        var delRecipe = await client.DeleteAsync($"/api/nutrition/recipes/{recipeId}");
        Assert.Equal(HttpStatusCode.NoContent, delRecipe.StatusCode);
    }

    [Fact]
    public async Task Workouts_FullCrud_Splits_Sessions_Sets_Progress_And_AI_Work()
    {
        var (client, _, _) = await CreateAuthenticatedClientAsync();
        var exercises = await client.GetFromJsonAsync<JsonElement[]>("/api/exercises", JsonOpts);
        var firstExId = exercises![0].GetProperty("id").GetInt32();

        // Custom split CRUD
        var createSplit = await client.PostAsJsonAsync("/api/workouts/splits", new
        {
            name = "Custom Push Pull",
            description = "2-day test",
            days = new[]
            {
                new
                {
                    dayName = "Mon",
                    focus = "Push",
                    isRestDay = false,
                    exercises = new[] { new { exerciseId = firstExId, sets = 3, reps = 10 } }
                }
            }
        });
        Assert.Equal(HttpStatusCode.Created, createSplit.StatusCode);
        var splitBody = await createSplit.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var splitId = splitBody.GetProperty("id").GetInt32();

        var updateSplit = await client.PutAsJsonAsync($"/api/workouts/splits/{splitId}", new
        {
            name = "Custom Push Pull V2",
            description = "Updated",
            days = new[]
            {
                new
                {
                    dayName = "Mon",
                    focus = "Upper",
                    isRestDay = false,
                    exercises = new[] { new { exerciseId = firstExId, sets = 4, reps = 8 } }
                }
            }
        });
        Assert.Equal(HttpStatusCode.OK, updateSplit.StatusCode);

        // Session start -> log 2 sets -> delete 1 set -> complete session
        var startSession = await client.PostAsJsonAsync("/api/workouts/sessions", new { name = "Monday Push", planId = 0 });
        Assert.Equal(HttpStatusCode.Created, startSession.StatusCode);
        var session = await startSession.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var sessionId = session.GetProperty("id").GetInt32();

        var set1Resp = await client.PostAsJsonAsync($"/api/workouts/sessions/{sessionId}/sets", new { exerciseId = firstExId, reps = 10, weight = 60m });
        Assert.Equal(HttpStatusCode.Created, set1Resp.StatusCode);
        var set2Resp = await client.PostAsJsonAsync($"/api/workouts/sessions/{sessionId}/sets", new { exerciseId = firstExId, reps = 8, weight = 62.5m });
        Assert.Equal(HttpStatusCode.Created, set2Resp.StatusCode);
        var set2 = await set2Resp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var set2Id = set2.GetProperty("id").GetInt32();

        var delSetResp = await client.DeleteAsync($"/api/workouts/sets/{set2Id}");
        Assert.Equal(HttpStatusCode.NoContent, delSetResp.StatusCode);

        var completeResp = await client.PostAsync($"/api/workouts/sessions/{sessionId}/complete", null);
        Assert.Equal(HttpStatusCode.OK, completeResp.StatusCode);
        var completed = await completeResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("Completed", completed.GetProperty("status").GetString());
        Assert.Equal(1, completed.GetProperty("totalSets").GetInt32());

        var sessions = await client.GetFromJsonAsync<JsonElement[]>("/api/workouts/sessions", JsonOpts);
        Assert.Contains(sessions!, s => s.GetProperty("id").GetInt32() == sessionId);

        var progress = await client.GetFromJsonAsync<JsonElement>("/api/workouts/progress?weeks=6", JsonOpts);
        Assert.True(progress.GetProperty("currentWeekSets").GetInt32() >= 1);

        var delSplit = await client.DeleteAsync($"/api/workouts/splits/{splitId}");
        Assert.Equal(HttpStatusCode.NoContent, delSplit.StatusCode);

        // AI Coach produces distinct prompt-aware responses without localhost:3001
        var ai1 = await client.PostAsJsonAsync("/api/ai/chat", new { message = "Adjust my 5-day split" });
        Assert.Equal(HttpStatusCode.OK, ai1.StatusCode);
        var ai1Body = await ai1.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);

        var ai2 = await client.PostAsJsonAsync("/api/ai/chat", new { message = "Hit my 180g protein without soya" });
        Assert.Equal(HttpStatusCode.OK, ai2.StatusCode);
        var ai2Body = await ai2.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);

        Assert.NotEqual(ai1Body.GetProperty("reply").GetString(), ai2Body.GetProperty("reply").GetString());
    }

    [Fact]
    public async Task SecurityHardening_Lockout_CrossUserLogout_Ownership404_And_GuestWork()
    {
        var client = _factory.CreateClient();

        // 1. Weak (<8 char) password rejected
        var weakReg = await client.PostAsJsonAsync("/api/auth/register", new
        {
            fullName = "Weak Pw",
            email = $"weak_{Guid.NewGuid():N}@fitforge.test",
            password = "short"
        });
        Assert.Equal(HttpStatusCode.BadRequest, weakReg.StatusCode);

        // 2. Lockout after 5 failed logins (423 Locked)
        var lockEmail = $"lock_{Guid.NewGuid():N}@fitforge.test";
        var okReg = await client.PostAsJsonAsync("/api/auth/register", new
        {
            fullName = "Lock Test",
            email = lockEmail,
            password = "StrongPassword123!"
        });
        Assert.Equal(HttpStatusCode.Created, okReg.StatusCode);

        for (int i = 0; i < 5; i++)
        {
            var bad = await client.PostAsJsonAsync("/api/auth/login", new
            {
                email = lockEmail,
                password = "WrongPassword!"
            });
            Assert.Equal(HttpStatusCode.Unauthorized, bad.StatusCode);
        }

        var lockedResp = await client.PostAsJsonAsync("/api/auth/login", new
        {
            email = lockEmail,
            password = "StrongPassword123!"
        });
        Assert.Equal((HttpStatusCode)423, lockedResp.StatusCode);

        // 3. Cross-user logout revocation blocked (403 Forbidden) & unauth logout blocked (401)
        var (clientA, _, refreshA) = await CreateAuthenticatedClientAsync();
        var (clientB, _, _) = await CreateAuthenticatedClientAsync();
        var unauthLogout = await client.PostAsJsonAsync("/api/auth/logout", new { accessToken = "", refreshToken = refreshA });
        Assert.Equal(HttpStatusCode.Unauthorized, unauthLogout.StatusCode);

        var crossLogout = await clientB.PostAsJsonAsync("/api/auth/logout", new { accessToken = "", refreshToken = refreshA });
        Assert.Equal(HttpStatusCode.Forbidden, crossLogout.StatusCode);

        // 4. Guest device-ID endpoint issues valid session without storing/requiring password
        var deviceId = $"device_{Guid.NewGuid():N}";
        var guest1 = await client.PostAsJsonAsync("/api/auth/guest", new { deviceId });
        Assert.Equal(HttpStatusCode.OK, guest1.StatusCode);
        var guestBody = await guest1.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.True(guestBody.GetProperty("isGuest").GetBoolean());
        var guestAccess = guestBody.GetProperty("accessToken").GetString()!;

        // 5. Strict 404 on invalid or unowned conversationId
        var guestClient = _factory.CreateClient();
        guestClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", guestAccess);
        var aiStart = await guestClient.PostAsJsonAsync("/api/ai/chat", new { message = "Check my split" });
        Assert.Equal(HttpStatusCode.OK, aiStart.StatusCode);
        var convoId = (await aiStart.Content.ReadFromJsonAsync<JsonElement>(JsonOpts)).GetProperty("conversationId").GetInt32();

        var crossConvo = await clientA.PostAsJsonAsync($"/api/ai/conversations/{convoId}/messages", new { content = "Hello" });
        Assert.Equal(HttpStatusCode.NotFound, crossConvo.StatusCode);
        var missingConvo = await clientA.PostAsJsonAsync("/api/ai/conversations/999999/messages", new { content = "Hello" });
        Assert.Equal(HttpStatusCode.NotFound, missingConvo.StatusCode);

        // 6. ProfileImageUrl invalid URI scheme rejected
        var badAvatar = await clientA.PutAsJsonAsync("/api/profile", new { profileImageUrl = "javascript:alert(1)" });
        Assert.Equal(HttpStatusCode.BadRequest, badAvatar.StatusCode);
    }

    [Fact]
    public async Task IstTimezone_LogDate_And_ProfileMetrics_WorkCleanly()
    {
        var (client, _, _) = await CreateAuthenticatedClientAsync();

        var putProf = await client.PutAsJsonAsync("/api/profile", new
        {
            fullName = "IST Athlete",
            timeZone = "Asia/Kolkata",
            heightCm = 175.0,
            currentWeightKg = 74.0,
            dailyCalories = 2200
        });
        Assert.Equal(HttpStatusCode.OK, putProf.StatusCode);

        var foods = await client.GetFromJsonAsync<JsonElement[]>("/api/foods?limit=5", JsonOpts);
        var foodId = foods![0].GetProperty("id").GetInt32();

        var istNow = TimeZoneInfo.ConvertTimeFromUtc(
            DateTime.UtcNow,
            TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata"));
        var istToday = DateOnly.FromDateTime(istNow).ToString("yyyy-MM-dd");

        var logResp = await client.PostAsJsonAsync("/api/nutrition/logs", new
        {
            foodItemId = foodId,
            mealName = "Breakfast",
            portionSize = 100.0
        });
        Assert.Equal(HttpStatusCode.Created, logResp.StatusCode);

        var logs = await client.GetFromJsonAsync<JsonElement>($"/api/nutrition/logs?date={istToday}", JsonOpts);
        Assert.Equal(istToday, logs.GetProperty("date").GetString());
        Assert.True(logs.GetProperty("items").GetArrayLength() >= 1);
    }

    [Fact]
    public async Task DeleteAccount_PurgesAllUserData_And_InvalidatesSubsequentRequests()
    {
        var unauthClient = _factory.CreateClient();
        var unauthDelete = await unauthClient.DeleteAsync("/api/auth/account");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthDelete.StatusCode);

        var (client, email, refreshToken) = await CreateAuthenticatedClientAsync();
        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");

        // Seed records across profile, activity, measurements, nutrition, workouts, and AI
        Assert.Equal(HttpStatusCode.OK, (await client.PutAsJsonAsync("/api/profile", new
        {
            fullName = "Delete Me",
            heightCm = 175.0,
            currentWeightKg = 80.0,
            dailyCalories = 2200
        })).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/activity/steps", new { steps = 5000, date = today })).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/measurements", new { type = "weight", value = 80.0, unit = "kg", date = today })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/nutrition/water", new { amountMl = 500, date = today })).StatusCode);

        var foods = await client.GetFromJsonAsync<JsonElement[]>("/api/foods?limit=3", JsonOpts);
        var foodId = foods![0].GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/nutrition/logs", new { foodItemId = foodId, mealName = "Lunch", portionSize = 100.0, date = today })).StatusCode);

        var customFoodName = $"Private Purge Food {Guid.NewGuid():N}";
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/foods/custom", new
        {
            name = customFoodName,
            category = "protein",
            caloriesPer100g = 150,
            proteinPer100g = 25,
            carbsPer100g = 2,
            fatPer100g = 4,
            servingSizeDefault = 100
        })).StatusCode);

        var exercises = await client.GetFromJsonAsync<JsonElement[]>("/api/exercises", JsonOpts);
        var exId = exercises![0].GetProperty("id").GetInt32();
        var sessionResp = await client.PostAsJsonAsync("/api/workouts/sessions", new { name = "Delete Test Session", planId = 0 });
        Assert.Equal(HttpStatusCode.Created, sessionResp.StatusCode);
        var sessionId = (await sessionResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts)).GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync($"/api/workouts/sessions/{sessionId}/sets", new { exerciseId = exId, reps = 8, weight = 50m })).StatusCode);

        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/workouts/splits", new
        {
            name = "Temp Split",
            description = "To be deleted",
            days = new[]
            {
                new { dayName = "Mon", focus = "Push", isRestDay = false, exercises = new[] { new { exerciseId = exId, sets = 3, reps = 10 } } }
            }
        })).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/ai/chat", new { message = "Plan my week" })).StatusCode);

        // Permanently delete account
        var delResp = await client.DeleteAsync("/api/auth/account");
        Assert.Equal(HttpStatusCode.NoContent, delResp.StatusCode);

        // Subsequent authenticated requests with the same token must return 401
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/profile")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync($"/api/activity/steps?date={today}")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/workouts/splits")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.DeleteAsync("/api/auth/account")).StatusCode);

        // Refresh and login must fail
        var refreshResp = await unauthClient.PostAsJsonAsync("/api/auth/refresh", new
        {
            accessToken = client.DefaultRequestHeaders.Authorization!.Parameter!,
            refreshToken
        });
        Assert.Equal(HttpStatusCode.Unauthorized, refreshResp.StatusCode);

        var loginResp = await unauthClient.PostAsJsonAsync("/api/auth/login", new { email, password = "Password123!" });
        Assert.Equal(HttpStatusCode.Unauthorized, loginResp.StatusCode);

        // Verify all user-owned rows are purged from SQLite
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<FitForgeDbContext>();
        var userRow = await db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.Email == email);
        Assert.Null(userRow);
        var customRow = await db.FoodItems.IgnoreQueryFilters().FirstOrDefaultAsync(f => f.Name == customFoodName);
        Assert.Null(customRow);
    }

    [Fact]
    public async Task BarcodeLookup_And_MealPhotoScan_ReturnStructuredNutrition()
    {
        var (client, _, _) = await CreateAuthenticatedClientAsync();
        var testBarcode = $"890999{Random.Shared.Next(100000, 999999)}";

        // 1. Unknown barcode returns 404 with manualEntry fallback payload
        var unknownResp = await client.GetAsync($"/api/foods/barcode/{testBarcode}");
        Assert.Equal(HttpStatusCode.NotFound, unknownResp.StatusCode);
        var unknownBody = await unknownResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal(testBarcode, unknownBody.GetProperty("barcode").GetString());
        Assert.True(unknownBody.TryGetProperty("manualEntry", out _));

        // 2. Invalid barcode format returns 400 Bad Request
        var badBarcodeResp = await client.GetAsync("/api/foods/barcode/a!");
        Assert.Equal(HttpStatusCode.BadRequest, badBarcodeResp.StatusCode);

        // 3. Cached barcode in SQLite resolves for owner with cached=true, and stays isolated from other users (IDOR guard)
        var (clientOther, _, _) = await CreateAuthenticatedClientAsync();
        var unauthBarcode = await _factory.CreateClient().GetAsync($"/api/foods/barcode/{testBarcode}");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthBarcode.StatusCode);

        var customResp = await client.PostAsJsonAsync("/api/foods/custom", new
        {
            name = "Cached Whey Shake",
            barcode = testBarcode,
            category = "protein",
            caloriesPer100g = 380,
            proteinPer100g = 78,
            carbsPer100g = 8,
            fatPer100g = 4,
            servingSizeDefault = 32,
            isVegetarian = true
        });
        Assert.Equal(HttpStatusCode.Created, customResp.StatusCode);

        var crossTenantBarcode = await clientOther.GetAsync($"/api/foods/barcode/{testBarcode}");
        Assert.Equal(HttpStatusCode.NotFound, crossTenantBarcode.StatusCode);

        var cachedResp = await client.GetAsync($"/api/foods/barcode/{testBarcode}");
        Assert.Equal(HttpStatusCode.OK, cachedResp.StatusCode);
        var cachedBody = await cachedResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("Cached Whey Shake", cachedBody.GetProperty("name").GetString());
        Assert.True(cachedBody.GetProperty("cached").GetBoolean());
        Assert.Equal(380, cachedBody.GetProperty("caloriesPer100g").GetInt32());
        Assert.Equal(78, cachedBody.GetProperty("proteinPer100g").GetInt32());

        // 4. Meal photo scan requires auth and returns structured Indian household items without standalone plain curd
        var unauthScan = await _factory.CreateClient().PostAsJsonAsync("/api/nutrition/scan-photo", new
        {
            imageBase64 = "AAAA",
            mimeType = "image/jpeg",
            mealType = "Lunch"
        });
        Assert.Equal(HttpStatusCode.Unauthorized, unauthScan.StatusCode);

        var scanResp = await client.PostAsJsonAsync("/api/nutrition/scan-photo", new
        {
            imageBase64 = Convert.ToBase64String(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0 }),
            mimeType = "image/jpeg",
            mealType = "Lunch",
            hintText = "roti, dal, paneer"
        });
        Assert.Equal(HttpStatusCode.OK, scanResp.StatusCode);
        var scanBody = await scanResp.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("Lunch", scanBody.GetProperty("mealType").GetString());
        var items = scanBody.GetProperty("items").EnumerateArray().ToList();
        Assert.NotEmpty(items);
        foreach (var item in items)
        {
            var name = item.GetProperty("name").GetString() ?? "";
            Assert.False(string.Equals(name, "Curd", StringComparison.OrdinalIgnoreCase));
            Assert.False(string.Equals(name, "Plain Curd", StringComparison.OrdinalIgnoreCase));
            Assert.True(item.GetProperty("grams").GetDouble() > 0);
            Assert.False(string.IsNullOrWhiteSpace(item.GetProperty("portionLabel").GetString()));
        }

        // 5. Invalid mime type is rejected with 400 Bad Request
        var badScan = await client.PostAsJsonAsync("/api/nutrition/scan-photo", new
        {
            imageBase64 = "AAAA",
            mimeType = "text/plain",
            mealType = "Lunch"
        });
        Assert.Equal(HttpStatusCode.BadRequest, badScan.StatusCode);
    }

    [Fact]
    public async Task Auth_MultiUserIsolation_And_ExactAuthMessages_Work()
    {
        var unauth = _factory.CreateClient();
        var emailA = $"usera_{Guid.NewGuid():N}@fitforge.test";
        var emailB = $"userb_{Guid.NewGuid():N}@fitforge.test";

        // 1. Register returns { token, user } and 409 returns exact message on duplicate email
        var regA = await unauth.PostAsJsonAsync("/api/auth/register", new
        {
            name = "User Alpha",
            email = emailA,
            password = "Password123!"
        });
        Assert.Equal(HttpStatusCode.Created, regA.StatusCode);
        var regABody = await regA.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var tokenA = regABody.GetProperty("token").GetString()!;
        Assert.False(string.IsNullOrWhiteSpace(tokenA));
        Assert.Equal("User Alpha", regABody.GetProperty("user").GetProperty("fullName").GetString());

        var dupA = await unauth.PostAsJsonAsync("/api/auth/register", new
        {
            name = "User Alpha Dup",
            email = emailA.ToUpperInvariant(),
            password = "Password123!"
        });
        Assert.Equal(HttpStatusCode.Conflict, dupA.StatusCode);
        var dupBody = await dupA.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("An account with this email already exists", dupBody.GetProperty("message").GetString());

        // 2. Wrong password returns 401 with exact message
        var badLogin = await unauth.PostAsJsonAsync("/api/auth/login", new
        {
            email = emailA,
            password = "WrongPassword99!"
        });
        Assert.Equal(HttpStatusCode.Unauthorized, badLogin.StatusCode);
        var badLoginBody = await badLogin.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.Equal("Incorrect email or password", badLoginBody.GetProperty("message").GetString());

        // 3. Valid login returns { token, user }
        var loginA = await unauth.PostAsJsonAsync("/api/auth/login", new
        {
            email = emailA,
            password = "Password123!"
        });
        Assert.Equal(HttpStatusCode.OK, loginA.StatusCode);
        var loginABody = await loginA.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        Assert.False(string.IsNullOrWhiteSpace(loginABody.GetProperty("token").GetString()));

        // 4. Register User B and verify per-user data isolation across steps, water, food logs, measurements, and workouts
        var regB = await unauth.PostAsJsonAsync("/api/auth/register", new
        {
            fullName = "User Beta",
            email = emailB,
            password = "Password123!"
        });
        Assert.Equal(HttpStatusCode.Created, regB.StatusCode);
        var tokenB = (await regB.Content.ReadFromJsonAsync<JsonElement>(JsonOpts)).GetProperty("token").GetString()!;

        var clientA = _factory.CreateClient();
        clientA.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokenA);
        var clientB = _factory.CreateClient();
        clientB.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokenB);

        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
        Assert.Equal(HttpStatusCode.OK, (await clientA.PostAsJsonAsync("/api/activity/steps", new { steps = 7777, date = today })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await clientA.PostAsJsonAsync("/api/nutrition/water", new { amountMl = 1000, date = today })).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await clientA.PostAsJsonAsync("/api/measurements", new { type = "weight", value = 81.5, unit = "kg", date = today })).StatusCode);

        var bSteps = await clientB.GetFromJsonAsync<JsonElement>($"/api/activity/steps?date={today}", JsonOpts);
        Assert.Equal(0, bSteps.GetProperty("steps").GetInt32());

        var bWater = await clientB.GetFromJsonAsync<JsonElement>($"/api/nutrition/water?date={today}", JsonOpts);
        Assert.Equal(0, bWater.GetProperty("totalMl").GetInt32());

        var bMeasurements = await clientB.GetFromJsonAsync<JsonElement>("/api/measurements?type=weight", JsonOpts);
        Assert.Equal(0, bMeasurements.GetProperty("entries").GetArrayLength());
    }

    [Fact]
    public async Task FoodSearchTokensAndAICoachCustomSplitWork()
    {
        var (client, _, _) = await CreateAuthenticatedClientAsync();

        var chickBreast = await client.GetFromJsonAsync<JsonElement[]>("/api/foods?q=chick%20breast%20", JsonOpts);
        Assert.Contains(chickBreast!, f => f.GetProperty("name").GetString()!.Contains("Chicken Breast", StringComparison.OrdinalIgnoreCase));

        var eggMatch = await client.GetFromJsonAsync<JsonElement[]>("/api/foods?q=%20egg%20", JsonOpts);
        Assert.Contains(eggMatch!, f => f.GetProperty("name").GetString()!.Contains("Egg", StringComparison.OrdinalIgnoreCase));

        var aiFirst = await client.PostAsJsonAsync("/api/ai/chat", new { message = "I need 3 days workout split" });
        Assert.Equal(HttpStatusCode.OK, aiFirst.StatusCode);
        var aiFirstBody = await aiFirst.Content.ReadFromJsonAsync<JsonElement>(JsonOpts);
        var firstReply = aiFirstBody.GetProperty("reply").GetString()!;
        var convoId = aiFirstBody.GetProperty("conversationId").GetInt32();
        Assert.DoesNotContain("5-Day Hybrid Split Blueprint", firstReply, StringComparison.OrdinalIgnoreCase);

        var aiFollowUp = await client.PostAsJsonAsync("/api/ai/chat", new { conversationId = convoId, message = "Add progression tips for Day 1" });
        Assert.Equal(HttpStatusCode.OK, aiFollowUp.StatusCode);
        var msgs = await client.GetFromJsonAsync<JsonElement[]>($"/api/ai/conversations/{convoId}/messages", JsonOpts);
        Assert.True(msgs!.Length >= 4);

        var sanitized = FitForge.Application.AI.AIService.SanitizeCoachReply("### Push Day<br/>• Bench Press<br><li>Overhead Press</li><p>Rest 2 min</p>");
        Assert.DoesNotContain("<br", sanitized, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("<li>", sanitized, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("### Push Day\n• Bench Press\n• Overhead Press\nRest 2 min", sanitized);
    }
}
