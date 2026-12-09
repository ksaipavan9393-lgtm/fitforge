using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Configuration;

namespace FitForge.Application.AI;

public interface IAIClient
{
    Task<string?> TryCompleteAsync(
        string systemPrompt,
        string userPrompt,
        CancellationToken cancellationToken = default);
}

public class AIClient : IAIClient
{
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IConfiguration _configuration;

    public AIClient(IHttpClientFactory httpClientFactory, IConfiguration configuration)
    {
        _httpClientFactory = httpClientFactory;
        _configuration = configuration;
    }

    public async Task<string?> TryCompleteAsync(
        string systemPrompt,
        string userPrompt,
        CancellationToken cancellationToken = default)
    {
        var apiKey = Environment.GetEnvironmentVariable("AI_API_KEY") ?? _configuration["AI:ApiKey"];
        var baseUrl = Environment.GetEnvironmentVariable("AI_BASE_URL") ?? _configuration["AI:BaseUrl"];
        var model = Environment.GetEnvironmentVariable("AI_MODEL") ?? _configuration["AI:Model"] ?? "gpt-4o-mini";

        if (!string.IsNullOrWhiteSpace(apiKey) && !string.IsNullOrWhiteSpace(baseUrl))
        {
            var endpoint = baseUrl.TrimEnd('/') + (baseUrl.TrimEnd('/').EndsWith("/chat/completions", StringComparison.OrdinalIgnoreCase)
                ? string.Empty
                : "/chat/completions");
            var cloudReply = await SendChatRequestAsync(endpoint, apiKey, model, systemPrompt, userPrompt, 20, cancellationToken);
            if (!string.IsNullOrWhiteSpace(cloudReply))
                return cloudReply;
        }

        var localEndpoint = _configuration["AI:LocalEndpoint"] ?? _configuration["AI:Endpoint"];
        if (!string.IsNullOrWhiteSpace(localEndpoint))
        {
            var localReply = await SendChatRequestAsync(localEndpoint, null, model, systemPrompt, userPrompt, 2, cancellationToken);
            if (!string.IsNullOrWhiteSpace(localReply))
                return localReply;
        }

        return null;
    }

    private async Task<string?> SendChatRequestAsync(
        string endpoint,
        string? bearerKey,
        string model,
        string systemPrompt,
        string userPrompt,
        int timeoutSeconds,
        CancellationToken cancellationToken)
    {
        try
        {
            var client = _httpClientFactory.CreateClient("AIClient");
            using var req = new HttpRequestMessage(HttpMethod.Post, endpoint);
            if (!string.IsNullOrWhiteSpace(bearerKey))
            {
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearerKey);
            }

            req.Content = JsonContent.Create(new
            {
                model,
                messages = new[]
                {
                    new { role = "system", content = systemPrompt },
                    new { role = "user", content = userPrompt }
                }
            });

            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(timeoutSeconds));

            using var response = await client.SendAsync(req, timeoutCts.Token);
            if (!response.IsSuccessStatusCode)
                return null;

            await using var stream = await response.Content.ReadAsStreamAsync(timeoutCts.Token);
            using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: timeoutCts.Token);

            if (doc.RootElement.TryGetProperty("choices", out var choices) &&
                choices.ValueKind == JsonValueKind.Array &&
                choices.GetArrayLength() > 0 &&
                choices[0].TryGetProperty("message", out var msg) &&
                msg.TryGetProperty("content", out var contentEl))
            {
                return contentEl.GetString()?.Trim();
            }
        }
        catch
        {
            // Local LLM or cloud endpoint unreachable; fall back cleanly to deterministic coaching engine.
        }

        return null;
    }
}
