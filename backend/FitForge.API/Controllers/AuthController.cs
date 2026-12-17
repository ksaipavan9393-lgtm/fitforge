using System.Collections.Concurrent;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.Net;
using System.Net.Mail;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using FitForge.Application.Auth;
using FitForge.Domain;
using FitForge.Infrastructure;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace FitForge.API.Controllers;

[ApiController]
[Route("api/auth")]
[Produces("application/json")]
public class AuthController : ControllerBase
{
    private const int MaxFailedAttempts = 5;
    private const int MaxOtpAttempts = 5;
    private static readonly TimeSpan LockoutDuration = TimeSpan.FromMinutes(15);
    private const string DisabledGuestHash = "!GUEST_ACCOUNT_NO_PASSWORD!";
    private const string GuestSecretHashPrefix = "!GUEST!";
    private static readonly ConcurrentDictionary<string, int> OtpAttemptTracker = new(StringComparer.Ordinal);

    private readonly IAuthService _authService;
    private readonly FitForgeDbContext _context;
    private readonly IWebHostEnvironment _env;
    private readonly IConfiguration _configuration;
    private readonly ILogger<AuthController> _logger;

    public AuthController(
        IAuthService authService,
        FitForgeDbContext context,
        IWebHostEnvironment env,
        IConfiguration configuration,
        ILogger<AuthController> logger)
    {
        _authService = authService;
        _context = context;
        _env = env;
        _configuration = configuration;
        _logger = logger;
    }

    public record ForgotPasswordRequest([Required, EmailAddress, MaxLength(160)] string Email);
    public record VerifyResetCodeRequest([Required, EmailAddress, MaxLength(160)] string Email, [Required, MaxLength(16)] string Code);
    public record ResetPasswordRequest([Required, EmailAddress, MaxLength(160)] string Email, [MaxLength(128)] string? Token, [MaxLength(16)] string? Code, [Required, MinLength(8), MaxLength(128)] string NewPassword);
    public record GuestSessionRequest(
        [Required, MinLength(16), MaxLength(128)] string DeviceId,
        [MaxLength(128)] string? GuestSecret = null,
        [MaxLength(256)] string? RefreshToken = null);

    [HttpPost("guest")]
    [AllowAnonymous]
    [EnableRateLimiting("guest")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public IActionResult CreateOrResumeGuest([FromBody] GuestSessionRequest request)
    {
        var trimmedDeviceId = request.DeviceId?.Trim() ?? string.Empty;
        if (!ModelState.IsValid || string.IsNullOrWhiteSpace(trimmedDeviceId) || !HasMinimumEntropy(trimmedDeviceId))
            return BadRequest(new { error = "Valid high-entropy deviceId (min 16 characters) is required." });

        var deviceHash = HashToken(trimmedDeviceId);
        var guestEmail = $"guest_{deviceHash[..24].ToLowerInvariant()}@fitforge.guest";

        var user = _context.Users.FirstOrDefault(u => u.Email == guestEmail);
        var refreshToken = _authService.GenerateRefreshToken();
        var expiryUtc = DateTime.UtcNow.AddDays(30);
        string? issuedGuestSecret = null;

        if (user != null)
        {
            var canResume = VerifyGuestOwnership(user, request.GuestSecret, request.RefreshToken);
            if (!canResume)
            {
                // Avoid blind resumption of an existing guest account from a deviceId alone;
                // issue a fresh isolated guest account instead.
                var nonce = Convert.ToHexString(RandomNumberGenerator.GetBytes(6)).ToLowerInvariant();
                guestEmail = $"guest_{deviceHash[..16].ToLowerInvariant()}_{nonce}@fitforge.guest";
                user = null;
            }
        }

        if (user == null)
        {
            issuedGuestSecret = Convert.ToBase64String(RandomNumberGenerator.GetBytes(24));
            user = new User
            {
                Email = guestEmail,
                FullName = "FitForge Athlete",
                PasswordHash = $"{GuestSecretHashPrefix}{HashToken(issuedGuestSecret)}",
                IsEmailConfirmed = true,
                RefreshToken = refreshToken,
                RefreshTokenExpiryTime = expiryUtc,
                LastLogin = DateTime.UtcNow
            };
            _context.Users.Add(user);
            _context.SaveChanges();
        }
        else
        {
            user.RefreshToken = refreshToken;
            user.RefreshTokenExpiryTime = expiryUtc;
            user.LastLogin = DateTime.UtcNow;
            _context.SaveChanges();
        }

        _context.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            Token = refreshToken,
            Expires = expiryUtc,
            IsRevoked = false
        });
        _context.SaveChanges();

        var (signingCredentials, _) = _authService.GetSigningCredentials();
        var claims = new List<Claim>
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Email, user.Email),
            new Claim(ClaimTypes.Name, user.FullName ?? "FitForge Athlete"),
            new Claim("user_type", "guest")
        };
        var accessToken = _authService.GenerateAccessToken(signingCredentials, claims);

        return Ok(new
        {
            accessToken,
            refreshToken,
            expiresIn = 3600,
            user.Id,
            user.Email,
            user.FullName,
            isGuest = true,
            guestSecret = issuedGuestSecret,
            user = new { user.Id, user.Email, user.FullName, isGuest = true }
        });
    }

    [HttpPost("register")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public IActionResult Register([FromBody] RegisterRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(normalizedEmail) || string.IsNullOrWhiteSpace(request.Password) || request.Password.Length < 8)
            return BadRequest(new { error = "Valid email and password (min 8 characters) are required" });

        if (_context.Users.Any(u => u.Email.ToLower() == normalizedEmail))
            return Conflict(new
            {
                error = "An account with this email already exists",
                message = "An account with this email already exists"
            });

        string hashedPassword = HashPassword(request.Password);
        var refreshToken = _authService.GenerateRefreshToken();
        var expiryUtc = DateTime.UtcNow.AddDays(30);
        var resolvedName = !string.IsNullOrWhiteSpace(request.FullName)
            ? request.FullName.Trim()
            : (request.Name?.Trim() ?? string.Empty);

        var user = new User
        {
            Email = normalizedEmail,
            FullName = resolvedName,
            PasswordHash = hashedPassword,
            IsEmailConfirmed = true,
            RefreshToken = refreshToken,
            RefreshTokenExpiryTime = expiryUtc
        };

        _context.Users.Add(user);
        _context.SaveChanges();

        AssignUnownedRecordsToFirstUser(user.Id);

        _context.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            Token = refreshToken,
            Expires = expiryUtc,
            IsRevoked = false
        });
        _context.SaveChanges();

        var accessToken = _authService.GenerateNewAccessToken(user);

        return Created("", new
        {
            token = accessToken,
            accessToken,
            refreshToken,
            expiresIn = 3600,
            user.Id,
            user.Email,
            user.FullName,
            user = new { user.Id, user.Email, user.FullName, name = user.FullName }
        });
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status423Locked)]
    public IActionResult Login([FromBody] LoginRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = _context.Users.FirstOrDefault(u => u.Email.ToLower() == normalizedEmail);

        if (user == null)
            return Unauthorized(new
            {
                error = "Incorrect email or password",
                message = "Incorrect email or password"
            });

        if (user.IsLockedOut && user.LockEndTime.HasValue)
        {
            if (user.LockEndTime.Value > DateTime.UtcNow)
            {
                return StatusCode(StatusCodes.Status423Locked, new
                {
                    error = "Account temporarily locked due to multiple failed attempts. Try again later."
                });
            }
            user.IsLockedOut = false;
            user.LockEndTime = null;
            user.FailedLoginAttempts = 0;
        }

        if (user.PasswordHash == DisabledGuestHash ||
            user.PasswordHash.StartsWith(GuestSecretHashPrefix, StringComparison.Ordinal) ||
            !VerifyPassword(request.Password, user.PasswordHash, out var needsRehash))
        {
            user.FailedLoginAttempts++;
            if (user.FailedLoginAttempts >= MaxFailedAttempts)
            {
                user.IsLockedOut = true;
                user.LockEndTime = DateTime.UtcNow.Add(LockoutDuration);
            }
            user.LastModifiedOn = DateTime.UtcNow;
            _context.SaveChanges();
            return Unauthorized(new
            {
                error = "Incorrect email or password",
                message = "Incorrect email or password"
            });
        }

        if (!user.IsEmailConfirmed)
            return Unauthorized(new { error = "Email not confirmed" });

        if (needsRehash)
        {
            user.PasswordHash = HashPassword(request.Password);
        }

        user.FailedLoginAttempts = 0;
        user.IsLockedOut = false;
        user.LockEndTime = null;

        var (signingCredentials, _) = _authService.GetSigningCredentials();
        var claims = new List<Claim>
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Email, user.Email),
            new Claim(ClaimTypes.Name, user.FullName ?? ""),
            new Claim("user_type", "registered")
        };

        var accessToken = _authService.GenerateAccessToken(signingCredentials, claims);
        var refreshToken = _authService.GenerateRefreshToken();
        var expiryUtc = DateTime.UtcNow.AddDays(30);

        user.RefreshToken = refreshToken;
        user.RefreshTokenExpiryTime = expiryUtc;
        user.LastLogin = DateTime.UtcNow;

        _context.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            Token = refreshToken,
            Expires = expiryUtc,
            IsRevoked = false
        });
        _context.SaveChanges();

        return Ok(new
        {
            token = accessToken,
            accessToken,
            refreshToken,
            expiresIn = 3600,
            user.Id,
            user.Email,
            user.FullName,
            user = new { user.Id, user.Email, user.FullName, name = user.FullName }
        });
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public IActionResult Refresh([FromBody] TokenRequest request)
    {
        var principal = _authService.GetPrincipalFromExpiredToken(request.AccessToken);
        if (principal == null)
            return Unauthorized(new { error = "Invalid access token" });

        var userIdRaw = principal.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!int.TryParse(userIdRaw, out var userId) || userId <= 0)
            return Unauthorized(new { error = "Invalid access token claims" });

        var user = _context.Users.FirstOrDefault(u => u.Id == userId);
        if (user == null)
            return Unauthorized(new { error = "User not found" });

        var storedToken = _context.RefreshTokens
            .FirstOrDefault(r => r.UserId == userId && r.Token == request.RefreshToken);

        bool tokenValid = false;
        if (storedToken != null)
        {
            if (storedToken.IsRevoked || storedToken.Expires < DateTime.UtcNow)
            {
                // Revoke active chain on suspected token reuse
                var activeTokens = _context.RefreshTokens.Where(r => r.UserId == userId && !r.IsRevoked).ToList();
                foreach (var t in activeTokens) t.IsRevoked = true;
                user.RefreshToken = null;
                user.RefreshTokenExpiryTime = null;
                _context.SaveChanges();
                return Unauthorized(new { error = "Refresh token revoked or expired" });
            }
            tokenValid = true;
        }
        else if (!string.IsNullOrEmpty(user.RefreshToken) &&
                 user.RefreshToken == request.RefreshToken &&
                 user.RefreshTokenExpiryTime.HasValue &&
                 user.RefreshTokenExpiryTime.Value >= DateTime.UtcNow)
        {
            tokenValid = true;
        }

        if (!tokenValid)
            return Unauthorized(new { error = "Invalid or expired refresh token" });

        var newAccessToken = _authService.GenerateNewAccessToken(user);
        var newRefreshToken = _authService.GenerateRefreshToken();
        var expiryUtc = DateTime.UtcNow.AddDays(30);

        if (storedToken != null)
        {
            storedToken.IsRevoked = true;
            storedToken.ReplacedByToken = newRefreshToken;
            storedToken.LastModifiedOn = DateTime.UtcNow;
        }

        _context.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            Token = newRefreshToken,
            Expires = expiryUtc,
            IsRevoked = false
        });

        user.RefreshToken = newRefreshToken;
        user.RefreshTokenExpiryTime = expiryUtc;
        _context.SaveChanges();

        return Ok(new
        {
            accessToken = newAccessToken,
            refreshToken = newRefreshToken,
            expiresIn = 3600
        });
    }

    [HttpPost("forgot-password")]
    [AllowAnonymous]
    [EnableRateLimiting("otp")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var smtpHost = (Environment.GetEnvironmentVariable("SMTP_HOST") ?? _configuration["Smtp:Host"] ?? "smtp.gmail.com").Trim();
        var smtpPortRaw = Environment.GetEnvironmentVariable("SMTP_PORT") ?? _configuration["Smtp:Port"];
        var smtpPort = int.TryParse(smtpPortRaw, out var parsedPort) && parsedPort > 0 ? parsedPort : 587;
        var smtpUser = (Environment.GetEnvironmentVariable("SMTP_USER") ?? _configuration["Smtp:Username"] ?? string.Empty).Trim();
        var smtpPass = (Environment.GetEnvironmentVariable("SMTP_PASS") ?? _configuration["Smtp:Password"] ?? string.Empty).Replace(" ", string.Empty).Trim();
        var fromName = (Environment.GetEnvironmentVariable("SMTP_FROM_NAME") ?? _configuration["Smtp:FromName"] ?? "FitForge").Trim();
        var smtpConfigured = !string.IsNullOrWhiteSpace(smtpUser) &&
                             !string.IsNullOrWhiteSpace(smtpPass) &&
                             !smtpPass.Equals("your16charapppassword", StringComparison.OrdinalIgnoreCase);

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == normalizedEmail);

        string? devResetToken = null;
        if (user != null)
        {
            var rawToken = RandomNumberGenerator.GetInt32(100_000, 1_000_000).ToString("D6");
            user.PasswordResetToken = HashToken(rawToken);
            user.PasswordResetTokenExpiry = DateTime.UtcNow.AddMinutes(15);
            user.LastModifiedOn = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            if (smtpConfigured)
            {
                try
                {
                    using var client = new SmtpClient(smtpHost, smtpPort)
                    {
                        EnableSsl = true,
                        DeliveryMethod = SmtpDeliveryMethod.Network,
                        UseDefaultCredentials = false,
                        Credentials = new NetworkCredential(smtpUser, smtpPass),
                        Timeout = 10000
                    };

                    using var mail = new MailMessage
                    {
                        From = new MailAddress(smtpUser, string.IsNullOrWhiteSpace(fromName) ? "FitForge" : fromName),
                        Subject = "Your FitForge Password Reset Code",
                        Body = $"Your FitForge password reset code is: {rawToken}\n\nThis 6-digit code expires in 15 minutes. If you did not request a password reset, you can safely ignore this email.",
                        IsBodyHtml = false
                    };
                    mail.To.Add(user.Email);
                    await client.SendMailAsync(mail);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Failed to send password reset email via SMTP host {Host}:{Port}", smtpHost, smtpPort);
                    return StatusCode(StatusCodes.Status503ServiceUnavailable, new
                    {
                        error = "Unable to send reset email right now. Please try again shortly."
                    });
                }
            }
            else if (_env.IsDevelopment() && string.IsNullOrWhiteSpace(smtpUser))
            {
                devResetToken = rawToken;
            }
        }

        return Ok(new
        {
            message = smtpConfigured
                ? "If an account exists for that email, a 6-digit reset code has been sent to your inbox."
                : "If an account exists for that email, password reset instructions have been generated.",
            devResetToken,
            expiresInMinutes = 15
        });
    }

    [HttpPost("verify-reset-code")]
    [AllowAnonymous]
    [EnableRateLimiting("otp")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public IActionResult VerifyResetCode([FromBody] VerifyResetCodeRequest request)
    {
        if (!ModelState.IsValid || string.IsNullOrWhiteSpace(request.Code))
            return BadRequest(new { error = "Email and 6-digit reset code are required." });

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = _context.Users.FirstOrDefault(u => u.Email.ToLower() == normalizedEmail);
        if (!TryValidateResetCodeForUser(user, normalizedEmail, request.Code))
        {
            return BadRequest(new { error = "Invalid or expired reset code" });
        }

        return Ok(new { verified = true, message = "OTP verified" });
    }

    [HttpPost("reset-password")]
    [AllowAnonymous]
    [EnableRateLimiting("otp")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public IActionResult ResetPassword([FromBody] ResetPasswordRequest request)
    {
        var rawToken = !string.IsNullOrWhiteSpace(request.Code)
            ? request.Code.Trim()
            : (request.Token?.Trim() ?? string.Empty);

        if (!ModelState.IsValid || string.IsNullOrWhiteSpace(rawToken))
            return BadRequest(new { error = "Email, reset code, and a valid new password (min 8 chars) are required." });

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = _context.Users.FirstOrDefault(u => u.Email.ToLower() == normalizedEmail);

        if (!TryValidateResetCodeForUser(user, normalizedEmail, rawToken))
        {
            return BadRequest(new { error = "Invalid or expired reset token" });
        }

        user!.PasswordHash = HashPassword(request.NewPassword);
        user.PasswordResetToken = null;
        user.PasswordResetTokenExpiry = null;
        user.RefreshToken = null;
        user.RefreshTokenExpiryTime = null;
        user.FailedLoginAttempts = 0;
        user.IsLockedOut = false;
        user.LockEndTime = null;
        user.LastModifiedOn = DateTime.UtcNow;

        var tokens = _context.RefreshTokens.Where(r => r.UserId == user.Id && !r.IsRevoked).ToList();
        foreach (var t in tokens) t.IsRevoked = true;

        _context.SaveChanges();

        return Ok(new { message = "Password has been reset successfully" });
    }

    [HttpPost("logout")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public IActionResult Logout([FromBody] TokenRequest? request)
    {
        var authUserIdRaw = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!int.TryParse(authUserIdRaw, out var authUserId) || authUserId <= 0)
        {
            if (!string.IsNullOrWhiteSpace(request?.AccessToken))
            {
                var principal = _authService.GetPrincipalFromExpiredToken(request.AccessToken);
                var raw = principal?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
                int.TryParse(raw, out authUserId);
            }
        }

        if (authUserId <= 0)
            return Unauthorized(new { error = "Authentication is required to log out." });

        var tokenVal = request?.RefreshToken;
        if (!string.IsNullOrWhiteSpace(tokenVal))
        {
            var tokenRow = _context.RefreshTokens.FirstOrDefault(r => r.Token == tokenVal);
            if (tokenRow != null)
            {
                if (tokenRow.UserId != authUserId)
                    return Forbid();

                tokenRow.IsRevoked = true;
                tokenRow.LastModifiedOn = DateTime.UtcNow;
            }
        }

        var authUser = _context.Users.FirstOrDefault(u => u.Id == authUserId);
        if (authUser != null)
        {
            authUser.RefreshToken = null;
            authUser.RefreshTokenExpiryTime = null;
            authUser.LastModifiedOn = DateTime.UtcNow;
        }

        var active = _context.RefreshTokens.Where(r => r.UserId == authUserId && !r.IsRevoked).ToList();
        foreach (var r in active)
        {
            r.IsRevoked = true;
            r.LastModifiedOn = DateTime.UtcNow;
        }

        _context.SaveChanges();
        return NoContent();
    }

    [HttpDelete("account")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> DeleteAccount()
    {
        var authUserIdRaw = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!int.TryParse(authUserIdRaw, out var userId) || userId <= 0)
            return Unauthorized(new { error = "Authentication is required." });

        var userExists = await _context.Users.AsNoTracking().AnyAsync(u => u.Id == userId);
        if (!userExists)
            return Unauthorized(new { error = "Account not found." });

        await using var tx = await _context.Database.BeginTransactionAsync();

        var convoIds = await _context.AIConversations
            .IgnoreQueryFilters()
            .Where(c => c.UserId == userId)
            .Select(c => c.Id)
            .ToListAsync();
        if (convoIds.Count > 0)
        {
            await _context.AIChatMessages
                .IgnoreQueryFilters()
                .Where(m => convoIds.Contains(m.AIConversationId))
                .ExecuteDeleteAsync();
        }
        await _context.AIConversations
            .IgnoreQueryFilters()
            .Where(c => c.UserId == userId)
            .ExecuteDeleteAsync();

        var sessionIds = await _context.WorkoutSessions
            .Where(s => s.UserId == userId)
            .Select(s => s.Id)
            .ToListAsync();
        if (sessionIds.Count > 0)
        {
            await _context.WorkoutSets
                .Where(s => sessionIds.Contains(s.WorkoutSessionId))
                .ExecuteDeleteAsync();
        }
        await _context.PersonalRecords.Where(p => p.UserId == userId).ExecuteDeleteAsync();
        await _context.WorkoutSessions.Where(s => s.UserId == userId).ExecuteDeleteAsync();

        var planIds = await _context.WorkoutPlans
            .Where(p => p.UserId == userId)
            .Select(p => p.Id)
            .ToListAsync();
        if (planIds.Count > 0)
        {
            var dayIds = await _context.WorkoutDays
                .Where(d => planIds.Contains(d.WorkoutPlanId))
                .Select(d => d.Id)
                .ToListAsync();
            if (dayIds.Count > 0)
            {
                await _context.WorkoutExercises
                    .Where(e => dayIds.Contains(e.WorkoutDayId))
                    .ExecuteDeleteAsync();
                await _context.WorkoutDays
                    .Where(d => planIds.Contains(d.WorkoutPlanId))
                    .ExecuteDeleteAsync();
            }
            await _context.WorkoutPlans
                .Where(p => p.UserId == userId)
                .ExecuteDeleteAsync();
        }

        await _context.FoodLogs.Where(f => f.UserId == userId).ExecuteDeleteAsync();
        await _context.FoodItems.Where(f => f.CreatedByUserId == userId).ExecuteDeleteAsync();
        await _context.CustomFoods.Where(c => c.UserId == userId).ExecuteDeleteAsync();
        await _context.Meals.Where(m => m.UserId == userId).ExecuteDeleteAsync();
        await _context.WaterLogs.Where(w => w.UserId == userId).ExecuteDeleteAsync();
        await _context.DailyActivities.Where(a => a.UserId == userId).ExecuteDeleteAsync();
        await _context.Measurements.Where(m => m.UserId == userId).ExecuteDeleteAsync();
        await _context.ProgressPhotos.Where(p => p.UserId == userId).ExecuteDeleteAsync();
        await _context.SleepLogs.Where(s => s.UserId == userId).ExecuteDeleteAsync();
        await _context.Notifications.Where(n => n.UserId == userId).ExecuteDeleteAsync();
        await _context.UserPreferences.Where(p => p.UserId == userId).ExecuteDeleteAsync();
        await _context.ConnectedHealthSources.Where(c => c.UserId == userId).ExecuteDeleteAsync();
        await _context.RefreshTokens.Where(r => r.UserId == userId).ExecuteDeleteAsync();
        await _context.UserProfiles.Where(p => p.UserId == userId).ExecuteDeleteAsync();
        await _context.Users.Where(u => u.Id == userId).ExecuteDeleteAsync();

        await tx.CommitAsync();
        return NoContent();
    }

    private void AssignUnownedRecordsToFirstUser(int userId)
    {
        var hasOtherRegisteredUsers = _context.Users
            .AsNoTracking()
            .Any(u => u.Id != userId && !u.Email.EndsWith("@fitforge.guest"));
        if (hasOtherRegisteredUsers)
            return;

        var validUserIds = _context.Users.AsNoTracking().Select(u => u.Id).ToHashSet();

        foreach (var plan in _context.WorkoutPlans.Where(p => !validUserIds.Contains(p.UserId)))
            plan.UserId = userId;
        foreach (var session in _context.WorkoutSessions.Where(s => !validUserIds.Contains(s.UserId)))
            session.UserId = userId;
        foreach (var pr in _context.PersonalRecords.Where(p => !validUserIds.Contains(p.UserId)))
            pr.UserId = userId;
        foreach (var meal in _context.Meals.Where(m => !validUserIds.Contains(m.UserId)))
            meal.UserId = userId;
        foreach (var foodLog in _context.FoodLogs.Where(f => !validUserIds.Contains(f.UserId)))
            foodLog.UserId = userId;
        foreach (var waterLog in _context.WaterLogs.Where(w => !validUserIds.Contains(w.UserId)))
            waterLog.UserId = userId;
        foreach (var measurement in _context.Measurements.Where(m => !validUserIds.Contains(m.UserId)))
            measurement.UserId = userId;
        foreach (var pref in _context.UserPreferences.Where(p => !validUserIds.Contains(p.UserId)))
            pref.UserId = userId;
        foreach (var custom in _context.CustomFoods.Where(c => !validUserIds.Contains(c.UserId)))
            custom.UserId = userId;

        var existingDates = _context.DailyActivities
            .Where(a => a.UserId == userId)
            .Select(a => a.Date)
            .ToHashSet();
        foreach (var act in _context.DailyActivities.Where(a => !validUserIds.Contains(a.UserId)))
        {
            if (!existingDates.Contains(act.Date))
            {
                act.UserId = userId;
                existingDates.Add(act.Date);
            }
        }

        if (!_context.UserProfiles.Any(p => p.UserId == userId))
        {
            var orphanProfile = _context.UserProfiles.FirstOrDefault(p => !validUserIds.Contains(p.UserId));
            if (orphanProfile != null)
                orphanProfile.UserId = userId;
        }
    }

    private bool TryValidateResetCodeForUser(User? user, string normalizedEmail, string rawCode)
    {
        if (user == null ||
            string.IsNullOrEmpty(user.PasswordResetToken) ||
            !user.PasswordResetTokenExpiry.HasValue ||
            user.PasswordResetTokenExpiry.Value < DateTime.UtcNow)
        {
            return false;
        }

        var attemptKey = $"{normalizedEmail}:{user.PasswordResetToken}";
        var incomingHash = HashToken(rawCode.Trim());
        if (!CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(user.PasswordResetToken),
                Encoding.UTF8.GetBytes(incomingHash)))
        {
            var attempts = OtpAttemptTracker.AddOrUpdate(attemptKey, 1, (_, existing) => existing + 1);
            if (attempts >= MaxOtpAttempts)
            {
                user.PasswordResetToken = null;
                user.PasswordResetTokenExpiry = null;
                user.LastModifiedOn = DateTime.UtcNow;
                _context.SaveChanges();
                OtpAttemptTracker.TryRemove(attemptKey, out _);
            }
            return false;
        }

        OtpAttemptTracker.TryRemove(attemptKey, out _);
        return true;
    }

    private static bool HasMinimumEntropy(string value)
    {
        return value.Length >= 16 && value.Where(c => !char.IsWhiteSpace(c)).Distinct().Count() >= 6;
    }

    private bool VerifyGuestOwnership(User user, string? guestSecret, string? refreshToken)
    {
        if (!string.IsNullOrWhiteSpace(guestSecret) &&
            user.PasswordHash.StartsWith(GuestSecretHashPrefix, StringComparison.Ordinal))
        {
            var expectedHex = user.PasswordHash[GuestSecretHashPrefix.Length..];
            var suppliedHex = HashToken(guestSecret);
            if (expectedHex.Length == suppliedHex.Length &&
                CryptographicOperations.FixedTimeEquals(
                    Encoding.UTF8.GetBytes(expectedHex),
                    Encoding.UTF8.GetBytes(suppliedHex)))
            {
                return true;
            }
        }

        if (!string.IsNullOrWhiteSpace(refreshToken))
        {
            var cleanRefresh = refreshToken.Trim();
            var hasActiveToken = _context.RefreshTokens
                .AsNoTracking()
                .Any(r => r.UserId == user.Id && r.Token == cleanRefresh && !r.IsRevoked && r.Expires > DateTime.UtcNow);
            if (hasActiveToken)
                return true;
        }

        return false;
    }

    private static string HashToken(string rawToken)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken.Trim()));
        return Convert.ToHexString(bytes);
    }

    private static string HashPassword(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, 100_000, HashAlgorithmName.SHA256, 32);

        var combined = new byte[48];
        Buffer.BlockCopy(salt, 0, combined, 0, 16);
        Buffer.BlockCopy(hash, 0, combined, 16, 32);
        return "v2:" + Convert.ToBase64String(combined);
    }

    private static bool VerifyPassword(string password, string storedHash, out bool needsRehash)
    {
        needsRehash = false;
        if (string.IsNullOrWhiteSpace(storedHash))
            return false;

        try
        {
            if (storedHash.StartsWith("v2:", StringComparison.Ordinal))
            {
                var combined = Convert.FromBase64String(storedHash[3..]);
                if (combined.Length != 48) return false;

                var salt = new byte[16];
                var hash = new byte[32];
                Buffer.BlockCopy(combined, 0, salt, 0, 16);
                Buffer.BlockCopy(combined, 16, hash, 0, 32);

                var testHash = Rfc2898DeriveBytes.Pbkdf2(password, salt, 100_000, HashAlgorithmName.SHA256, 32);
                return CryptographicOperations.FixedTimeEquals(hash, testHash);
            }

            var legacyCombined = Convert.FromBase64String(storedHash);
            if (legacyCombined.Length != 48) return false;

            var legacySalt = new byte[16];
            var legacyHash = new byte[32];
            Buffer.BlockCopy(legacyCombined, 0, legacySalt, 0, 16);
            Buffer.BlockCopy(legacyCombined, 16, legacyHash, 0, 32);

            var legacyTest = Rfc2898DeriveBytes.Pbkdf2(password, legacySalt, 10_000, HashAlgorithmName.SHA1, 32);
            var validLegacy = CryptographicOperations.FixedTimeEquals(legacyHash, legacyTest);
            if (validLegacy) needsRehash = true;
            return validLegacy;
        }
        catch (FormatException)
        {
            return false;
        }
    }
}
