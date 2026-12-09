namespace FitForge.Application.Common;

public static class TimeZoneHelper
{
    public const string DefaultTimeZoneId = "Asia/Kolkata";

    public static TimeZoneInfo ResolveTimeZone(string? timeZoneId)
    {
        if (!string.IsNullOrWhiteSpace(timeZoneId))
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(timeZoneId.Trim());
            }
            catch (TimeZoneNotFoundException) { }
            catch (InvalidTimeZoneException) { }
        }

        foreach (var fallbackId in new[] { DefaultTimeZoneId, "India Standard Time" })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(fallbackId);
            }
            catch (TimeZoneNotFoundException) { }
            catch (InvalidTimeZoneException) { }
        }

        return TimeZoneInfo.Utc;
    }

    public static DateTime GetUserNowLocal(string? timeZoneId)
    {
        var tz = ResolveTimeZone(timeZoneId);
        return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz);
    }

    public static DateOnly GetUserToday(string? timeZoneId)
    {
        return DateOnly.FromDateTime(GetUserNowLocal(timeZoneId));
    }

    public static (DateTime StartUtc, DateTime EndUtc) GetLocalDayBoundsUtc(DateOnly date, string? timeZoneId)
    {
        var tz = ResolveTimeZone(timeZoneId);
        var localStart = DateTime.SpecifyKind(date.ToDateTime(TimeOnly.MinValue), DateTimeKind.Unspecified);
        var localEnd = localStart.AddDays(1);
        return (
            TimeZoneInfo.ConvertTimeToUtc(localStart, tz),
            TimeZoneInfo.ConvertTimeToUtc(localEnd, tz)
        );
    }

    public static DateTime GetLocalMondayStartUtc(string? timeZoneId, out DateOnly currentLocalMonday)
    {
        var tz = ResolveTimeZone(timeZoneId);
        var localToday = DateOnly.FromDateTime(GetUserNowLocal(timeZoneId));
        var diff = (7 + (localToday.DayOfWeek - DayOfWeek.Monday)) % 7;
        currentLocalMonday = localToday.AddDays(-diff);
        var localMondayMidnight = DateTime.SpecifyKind(
            currentLocalMonday.ToDateTime(TimeOnly.MinValue),
            DateTimeKind.Unspecified);
        return TimeZoneInfo.ConvertTimeToUtc(localMondayMidnight, tz);
    }

    public static DateTime AddLocalDaysAsUtc(DateOnly localDate, int days, string? timeZoneId)
    {
        var tz = ResolveTimeZone(timeZoneId);
        var target = localDate.AddDays(days);
        var localMidnight = DateTime.SpecifyKind(target.ToDateTime(TimeOnly.MinValue), DateTimeKind.Unspecified);
        return TimeZoneInfo.ConvertTimeToUtc(localMidnight, tz);
    }
}
