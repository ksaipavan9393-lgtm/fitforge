using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Threading.RateLimiting;
using FitForge.Application.AI;
using FitForge.Application.Auth;
using FitForge.Application.Exercises;
using FitForge.Application.Nutrition;
using FitForge.Application.Profiles;
using FitForge.Application.Workouts;
using FitForge.Infrastructure;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Npgsql;

static RateLimitPartition<string> BuildUserOrIpPartition(HttpContext httpContext, int permitLimit)
{
    var userId = httpContext.User?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
    var partitionKey = !string.IsNullOrWhiteSpace(userId)
        ? $"user:{userId}"
        : $"ip:{httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown"}";
    return RateLimitPartition.GetFixedWindowLimiter(partitionKey, _ => new FixedWindowRateLimiterOptions
    {
        Window = TimeSpan.FromMinutes(1),
        PermitLimit = permitLimit,
        QueueLimit = 0
    });
}

LoadDotEnvFile();

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 12 * 1024 * 1024;
});

var rawDatabaseUrl = Environment.GetEnvironmentVariable("DATABASE_URL");
var rawConnectionString = !string.IsNullOrWhiteSpace(rawDatabaseUrl)
    ? rawDatabaseUrl.Trim()
    : (builder.Configuration.GetConnectionString("DefaultConnection") ?? "Data Source=fitforge.db").Trim();

if (IsPostgresConnectionString(rawConnectionString))
{
    AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);
    var npgsqlConnectionString = BuildPostgresConnectionString(rawConnectionString);
    builder.Services.AddDbContext<FitForgeDbContext>(options => options.UseNpgsql(npgsqlConnectionString));
}
else
{
    builder.Services.AddDbContext<FitForgeDbContext>(options => options.UseSqlite(rawConnectionString));
}

builder.Services.AddHttpContextAccessor();
builder.Services.AddMemoryCache(options => options.SizeLimit = 2048);
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.ForwardLimit = 1;
    if (!builder.Environment.IsDevelopment())
    {
        options.KnownNetworks.Clear();
        options.KnownProxies.Clear();
    }
});

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
    {
        var path = httpContext.Request.Path;
        var ipKey = httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";

        if (path.Equals("/api/auth/guest", StringComparison.OrdinalIgnoreCase))
        {
            return RateLimitPartition.GetFixedWindowLimiter($"ip_guest_hr:{ipKey}", _ => new FixedWindowRateLimiterOptions
            {
                Window = TimeSpan.FromHours(1),
                PermitLimit = 10,
                QueueLimit = 0
            });
        }

        if (path.StartsWithSegments("/api/ai", StringComparison.OrdinalIgnoreCase))
        {
            return RateLimitPartition.GetFixedWindowLimiter($"ip_ai:{ipKey}", _ => new FixedWindowRateLimiterOptions
            {
                Window = TimeSpan.FromMinutes(1),
                PermitLimit = 35,
                QueueLimit = 0
            });
        }

        if (path.StartsWithSegments("/api/nutrition/scan-photo", StringComparison.OrdinalIgnoreCase))
        {
            return RateLimitPartition.GetFixedWindowLimiter($"ip_vision:{ipKey}", _ => new FixedWindowRateLimiterOptions
            {
                Window = TimeSpan.FromMinutes(1),
                PermitLimit = 15,
                QueueLimit = 0
            });
        }

        if (path.StartsWithSegments("/api/foods/barcode", StringComparison.OrdinalIgnoreCase) ||
            path.StartsWithSegments("/api/nutrition/foods/barcode", StringComparison.OrdinalIgnoreCase))
        {
            return RateLimitPartition.GetFixedWindowLimiter($"ip_barcode:{ipKey}", _ => new FixedWindowRateLimiterOptions
            {
                Window = TimeSpan.FromMinutes(1),
                PermitLimit = 35,
                QueueLimit = 0
            });
        }

        return RateLimitPartition.GetNoLimiter("none");
    });
    options.AddPolicy("auth", httpContext =>
    {
        var ipKey = httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(ipKey, _ => new FixedWindowRateLimiterOptions
        {
            Window = TimeSpan.FromMinutes(1),
            PermitLimit = 40,
            QueueLimit = 0
        });
    });
    options.AddPolicy("guest", httpContext =>
    {
        var ipKey = $"guest:{httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown"}";
        return RateLimitPartition.GetFixedWindowLimiter(ipKey, _ => new FixedWindowRateLimiterOptions
        {
            Window = TimeSpan.FromMinutes(1),
            PermitLimit = 5,
            QueueLimit = 0
        });
    });
    options.AddPolicy("otp", httpContext =>
    {
        var ipKey = $"otp:{httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown"}";
        return RateLimitPartition.GetFixedWindowLimiter(ipKey, _ => new FixedWindowRateLimiterOptions
        {
            Window = TimeSpan.FromMinutes(1),
            PermitLimit = 10,
            QueueLimit = 0
        });
    });
    options.AddPolicy("foods", httpContext =>
    {
        var ipKey = $"foods:{httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown"}";
        return RateLimitPartition.GetFixedWindowLimiter(ipKey, _ => new FixedWindowRateLimiterOptions
        {
            Window = TimeSpan.FromMinutes(1),
            PermitLimit = 30,
            QueueLimit = 0
        });
    });
    options.AddPolicy("ai", httpContext => BuildUserOrIpPartition(httpContext, 25));
    options.AddPolicy("vision", httpContext => BuildUserOrIpPartition(httpContext, 10));
    options.AddPolicy("barcode", httpContext => BuildUserOrIpPartition(httpContext, 25));
});

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>();
builder.Services.AddCors(options =>
{
    options.AddPolicy("ExpoLanCors", policy =>
    {
        if (builder.Environment.IsDevelopment())
        {
            policy.AllowAnyOrigin()
                  .AllowAnyMethod()
                  .AllowAnyHeader();
        }
        else if (allowedOrigins != null && allowedOrigins.Length > 0)
        {
            policy.WithOrigins(allowedOrigins)
                  .AllowAnyMethod()
                  .AllowAnyHeader();
        }
    });
});

var jwtKey = Environment.GetEnvironmentVariable("JWT_KEY") ?? builder.Configuration["JWT:Key"];
if (string.IsNullOrWhiteSpace(jwtKey))
{
    if (builder.Environment.IsDevelopment())
    {
        jwtKey = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
    }
    else
    {
        throw new InvalidOperationException("JWT:Key / JWT_KEY must be configured outside Development.");
    }
}
builder.Configuration["JWT:Key"] = jwtKey;

var jwtIssuer = builder.Configuration["JWT:ValidIssuer"] ?? builder.Configuration["JWT:Issuer"] ?? "FitForge.API";
var jwtAudience = builder.Configuration["JWT:ValidAudience"] ?? "FitForge.Mobile";

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = jwtIssuer,
        ValidAudience = jwtAudience,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
    };
    options.Events = new JwtBearerEvents
    {
        OnTokenValidated = async context =>
        {
            var rawUserId = context.Principal?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            if (!int.TryParse(rawUserId, out var userId) || userId <= 0)
            {
                context.Fail("Invalid user identifier claim.");
                return;
            }

            var db = context.HttpContext.RequestServices.GetRequiredService<FitForgeDbContext>();
            var hasActiveSession = await db.RefreshTokens
                .AsNoTracking()
                .AnyAsync(r => r.UserId == userId && !r.IsRevoked && r.Expires > DateTime.UtcNow && r.User != null);
            if (!hasActiveSession)
            {
                context.Fail("Session has expired or been logged out.");
            }
        }
    };
});

builder.Services.AddAuthorization();

builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IExerciseService, ExerciseService>();
builder.Services.AddScoped<IWorkoutService, WorkoutService>();
builder.Services.AddScoped<IFoodService, FoodService>();
builder.Services.AddScoped<INutritionService, NutritionService>();
builder.Services.AddScoped<IProfileService, ProfileService>();
builder.Services.AddScoped<IAIClient, AIClient>();
builder.Services.AddScoped<IAIService, AIService>();

builder.Services.AddHttpClient("AIClient", client =>
{
    client.Timeout = TimeSpan.FromSeconds(30);
});

builder.Services.AddHttpClient("OpenFoodFacts", client =>
{
    client.BaseAddress = new Uri("https://world.openfoodfacts.org/");
    client.Timeout = TimeSpan.FromSeconds(5);
    client.DefaultRequestHeaders.UserAgent.ParseAdd("FitForgeMobile/1.0 (+https://fitforge.local)");
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var dbContext = scope.ServiceProvider.GetRequiredService<FitForgeDbContext>();
    if (dbContext.Database.IsSqlite())
    {
        dbContext.Database.Migrate();
    }
    else
    {
        dbContext.Database.EnsureCreated();
    }
    DbSeeder.Seed(dbContext);
}

app.UseForwardedHeaders();
app.UseExceptionHandler();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
else
{
    app.UseHsts();
    app.UseHttpsRedirection();
}

app.Use(async (context, next) =>
{
    context.Response.Headers.TryAdd("X-Content-Type-Options", "nosniff");
    context.Response.Headers.TryAdd("X-Frame-Options", "DENY");
    context.Response.Headers.TryAdd("Referrer-Policy", "no-referrer");
    await next();
});

app.UseCors("ExpoLanCors");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

var healthHandler = () => Results.Ok(new
{
    status = "healthy",
    service = "FitForge.API",
    timestamp = DateTime.UtcNow
});
app.MapGet("/health", healthHandler).AllowAnonymous();
app.MapGet("/api/health", healthHandler).AllowAnonymous();

app.MapControllers();

app.Run();

static void LoadDotEnvFile()
{
    var cwd = Directory.GetCurrentDirectory();
    var candidates = new[]
    {
        Path.Combine(cwd, ".env"),
        Path.Combine(cwd, "FitForge.API", ".env"),
        Path.Combine(cwd, "backend", "FitForge.API", ".env"),
        Path.Combine(AppContext.BaseDirectory, ".env"),
        Path.Combine(cwd, "..", "..", ".env")
    };

    foreach (var path in candidates)
    {
        if (!File.Exists(path)) continue;
        foreach (var rawLine in File.ReadAllLines(path))
        {
            var line = rawLine.Trim();
            if (string.IsNullOrEmpty(line) || line.StartsWith('#')) continue;
            var sep = line.IndexOf('=');
            if (sep <= 0) continue;
            var key = line[..sep].Trim();
            var value = line[(sep + 1)..].Trim().Trim('"');
            if (!string.IsNullOrEmpty(key) && string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable(key)))
            {
                Environment.SetEnvironmentVariable(key, value);
            }
        }
        break;
    }
}

static bool IsPostgresConnectionString(string value) =>
    value.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) ||
    value.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase) ||
    (value.Contains("Host=", StringComparison.OrdinalIgnoreCase) && value.Contains("Database=", StringComparison.OrdinalIgnoreCase));

static string BuildPostgresConnectionString(string input)
{
    if (!input.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
        !input.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
    {
        return input;
    }

    var uri = new Uri(input);
    var userInfo = uri.UserInfo.Split(':', 2);
    var username = userInfo.Length > 0 ? Uri.UnescapeDataString(userInfo[0]) : string.Empty;
    var password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty;

    var csb = new NpgsqlConnectionStringBuilder
    {
        Host = uri.Host,
        Port = uri.IsDefaultPort ? 5432 : uri.Port,
        Database = uri.AbsolutePath.Trim('/'),
        Username = username,
        Password = password,
        SslMode = SslMode.Require,
    };

    var query = uri.Query.TrimStart('?');
    if (!string.IsNullOrWhiteSpace(query))
    {
        foreach (var pair in query.Split('&', StringSplitOptions.RemoveEmptyEntries))
        {
            var kv = pair.Split('=', 2);
            var k = Uri.UnescapeDataString(kv[0]).Trim().ToLowerInvariant();
            var v = kv.Length > 1 ? Uri.UnescapeDataString(kv[1]).Trim() : string.Empty;
            if (k == "sslmode" && Enum.TryParse<SslMode>(v, true, out var parsedSsl))
            {
                csb.SslMode = parsedSsl;
            }
        }
    }

    return csb.ConnectionString;
}

public partial class Program { }

internal sealed class GlobalExceptionHandler : IExceptionHandler
{
    private readonly ILogger<GlobalExceptionHandler> _logger;
    private readonly IHostEnvironment _env;

    public GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger, IHostEnvironment env)
    {
        _logger = logger;
        _env = env;
    }

    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        _logger.LogError(exception, "Unhandled exception processing {Method} {Path}",
            httpContext.Request.Method, httpContext.Request.Path);

        var (status, title) = exception switch
        {
            UnauthorizedAccessException => (StatusCodes.Status401Unauthorized, "Unauthorized"),
            KeyNotFoundException => (StatusCodes.Status404NotFound, "Not Found"),
            ArgumentException => (StatusCodes.Status400BadRequest, "Bad Request"),
            _ => (StatusCodes.Status500InternalServerError, "Internal Server Error")
        };

        var problem = new ProblemDetails
        {
            Status = status,
            Title = title,
            Detail = _env.IsDevelopment() || status < 500 ? exception.Message : "An unexpected error occurred.",
            Instance = httpContext.Request.Path
        };

        httpContext.Response.StatusCode = status;
        await httpContext.Response.WriteAsJsonAsync(problem, cancellationToken);
        return true;
    }
}
