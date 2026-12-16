using System.ComponentModel.DataAnnotations;

namespace FitForge.Application.Auth;

public class RegisterRequest
{
    [Required, EmailAddress, MaxLength(160)]
    public string Email { get; set; } = string.Empty;
    [Required, MinLength(8), MaxLength(128)]
    public string Password { get; set; } = string.Empty;
    [MaxLength(120)]
    public string FullName { get; set; } = string.Empty;
    [MaxLength(120)]
    public string? Name { get; set; }
}