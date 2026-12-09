using FitForge.Domain;
using System;
using System.Collections.Generic;
using System.Security.Claims;

namespace FitForge.Application.Auth;

public interface IAuthService
{
    (Microsoft.IdentityModel.Tokens.SigningCredentials, string) GetSigningCredentials();
    string GenerateAccessToken(Microsoft.IdentityModel.Tokens.SigningCredentials credentials, List<Claim> claims);
    string GenerateRefreshToken();
    string GenerateNewAccessToken(User user);
    ClaimsPrincipal? GetPrincipalFromExpiredToken(string token);
}