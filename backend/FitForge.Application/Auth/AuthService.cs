using FitForge.Domain;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;
using System;
using System.Collections.Generic;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;

namespace FitForge.Application.Auth;

public class AuthService : IAuthService
{
    private readonly IConfiguration _configuration;

    public AuthService(IConfiguration configuration)
    {
        _configuration = configuration;
    }

    private string ResolveJwtKey()
    {
        return Environment.GetEnvironmentVariable("JWT_KEY")
            ?? _configuration["JWT:Key"]
            ?? throw new InvalidOperationException("JWT signing key is not configured.");
    }

    public (SigningCredentials, string) GetSigningCredentials()
    {
        var key = Encoding.UTF8.GetBytes(ResolveJwtKey());
        var signingKey = new SymmetricSecurityKey(key);
        var signingCredentials = new SigningCredentials(signingKey, SecurityAlgorithms.HmacSha256);
        return (signingCredentials, null!);
    }

    public string GenerateAccessToken(SigningCredentials credentials, List<Claim> claims)
    {
        var issuer = _configuration["JWT:ValidIssuer"] ?? _configuration["JWT:Issuer"] ?? "FitForge.API";
        var audience = _configuration["JWT:ValidAudience"] ?? "FitForge.Mobile";

        var token = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            expires: DateTime.UtcNow.AddHours(1),
            signingCredentials: credentials);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    public string GenerateRefreshToken()
    {
        var randomNumber = new byte[32];
        using var rng = RandomNumberGenerator.Create();
        rng.GetBytes(randomNumber);
        return Convert.ToBase64String(randomNumber);
    }

    public string GenerateNewAccessToken(User user)
    {
        var (signingCredentials, _) = GetSigningCredentials();
        var claims = new List<Claim>
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Email, user.Email),
            new Claim(ClaimTypes.Name, user.FullName ?? string.Empty),
            new Claim("user_type", "registered")
        };

        return GenerateAccessToken(signingCredentials, claims);
    }

    public ClaimsPrincipal? GetPrincipalFromExpiredToken(string token)
    {
        if (string.IsNullOrWhiteSpace(token))
            return null;

        var issuer = _configuration["JWT:ValidIssuer"] ?? _configuration["JWT:Issuer"] ?? "FitForge.API";
        var audience = _configuration["JWT:ValidAudience"] ?? "FitForge.Mobile";

        var tokenValidationParameters = new TokenValidationParameters
        {
            ValidateAudience = true,
            ValidateIssuer = true,
            ValidateLifetime = false,
            ValidateIssuerSigningKey = true,
            ValidAudience = audience,
            ValidIssuer = issuer,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(ResolveJwtKey()))
        };

        try
        {
            var tokenHandler = new JwtSecurityTokenHandler();
            var principal = tokenHandler.ValidateToken(token, tokenValidationParameters, out var securityToken);
            if (securityToken is not JwtSecurityToken jwt ||
                !jwt.Header.Alg.Equals(SecurityAlgorithms.HmacSha256, StringComparison.InvariantCultureIgnoreCase))
            {
                return null;
            }
            return principal;
        }
        catch
        {
            return null;
        }
    }
}
