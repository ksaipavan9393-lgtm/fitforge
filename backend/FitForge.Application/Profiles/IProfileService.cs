using FitForge.Domain;

namespace FitForge.Application.Profiles;

public interface IProfileService
{
    Task<UserDto> GetCurrentProfileAsync();
    Task UpdateProfileAsync(UpdateProfileRequest request);
}