using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Configuration;

namespace FitForge.Application.AI;

public sealed record AIChatMessageInput(string Role, string Content);

public interface IAIClient
{
    Task<string?> TryCompleteAsync(
        string systemPrompt,
        string userPrompt,
        CancellationToken cancellationToken = default);

    Task<string?> TryCompleteChatAsync(
        string systemPrompt,
        IReadOnlyList<AIChatMessageInput> messages,
        CancellationToken cancellationToken = default);

    Task<string?> TryAnalyzeMealImageAsync(
        string base64Image,
        string mimeType,
        string mealType,
        string? hintText,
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

    public Task<string?> TryCompleteAsync(
        string systemPrompt,
        string userPrompt,
        CancellationToken cancellationToken = default)
    {
        return TryCompleteChatAsync(
            systemPrompt,
            new[] { new AIChatMessageInput("user", userPrompt) },
            cancellationToken);
    }

    public async Task<string?> TryCompleteChatAsync(
        string systemPrompt,
        IReadOnlyList<AIChatMessageInput> messages,
        CancellationToken cancellationToken = default)
    {
        var apiKey = Environment.GetEnvironmentVariable("AI_API_KEY") ?? _configuration["AI:ApiKey"];
        var baseUrl = Environment.GetEnvironmentVariable("AI_BASE_URL") ?? _configuration["AI:BaseUrl"];
        var model = Environment.GetEnvironmentVariable("AI_MODEL") ?? _configuration["AI:Model"];

        if (!string.IsNullOrWhiteSpace(apiKey) && !string.IsNullOrWhiteSpace(baseUrl))
        {
            var endpoint = NormalizeChatCompletionsEndpoint(baseUrl);
            var cloudReply = await SendChatRequestAsync(
                endpoint,
                apiKey,
                string.IsNullOrWhiteSpace(model) ? "gpt-4o-mini" : model,
                systemPrompt,
                messages,
                20,
                cancellationToken);
            if (!string.IsNullOrWhiteSpace(cloudReply))
                return cloudReply;
        }

        var openRouterKey = Environment.GetEnvironmentVariable("OPENROUTER_API_KEY");
        if (!string.IsNullOrWhiteSpace(openRouterKey))
        {
            var reply = await SendChatRequestAsync(
                "https://openrouter.ai/api/v1/chat/completions",
                openRouterKey,
                string.IsNullOrWhiteSpace(model) ? "openai/gpt-4o-mini" : model,
                systemPrompt,
                messages,
                20,
                cancellationToken);
            if (!string.IsNullOrWhiteSpace(reply))
                return reply;
        }

        var nvidiaKey = Environment.GetEnvironmentVariable("NVIDIA_API_KEY");
        if (!string.IsNullOrWhiteSpace(nvidiaKey))
        {
            var reply = await SendChatRequestAsync(
                "https://integrate.api.nvidia.com/v1/chat/completions",
                nvidiaKey,
                string.IsNullOrWhiteSpace(model) ? "nvidia/nemotron-3.5-lightning-30b-a3b" : model,
                systemPrompt,
                messages,
                16,
                cancellationToken);
            if (!string.IsNullOrWhiteSpace(reply))
                return reply;
        }

        var localEndpoint = Environment.GetEnvironmentVariable("LOCAL_LLM_ENDPOINT")
            ?? _configuration["AI:LocalEndpoint"]
            ?? _configuration["AI:Endpoint"];
        if (!string.IsNullOrWhiteSpace(localEndpoint))
        {
            var localModel = Environment.GetEnvironmentVariable("AI_LOCAL_MODEL")
                ?? (string.IsNullOrWhiteSpace(model) ? "llama3.1:8b" : model);
            var localReply = await SendChatRequestAsync(
                NormalizeChatCompletionsEndpoint(localEndpoint),
                null,
                localModel,
                systemPrompt,
                messages,
                22,
                cancellationToken);
            if (!string.IsNullOrWhiteSpace(localReply))
                return localReply;
        }

        var freeLlmKey = Environment.GetEnvironmentVariable("FREELLMAPI_API_KEY");
        if (!string.IsNullOrWhiteSpace(freeLlmKey))
        {
            var freeBase = Environment.GetEnvironmentVariable("FREELLMAPI_BASE_URL") ?? baseUrl;
            if (!string.IsNullOrWhiteSpace(freeBase))
            {
                var reply = await SendChatRequestAsync(
                    NormalizeChatCompletionsEndpoint(freeBase),
                    freeLlmKey,
                    string.IsNullOrWhiteSpace(model) ? "auto" : model,
                    systemPrompt,
                    messages,
                    8,
                    cancellationToken);
                if (!string.IsNullOrWhiteSpace(reply))
                    return reply;
            }
        }

        return null;
    }

    private static string NormalizeChatCompletionsEndpoint(string baseUrl)
    {
        var trimmed = baseUrl.TrimEnd('/');
        return trimmed.EndsWith("/chat/completions", StringComparison.OrdinalIgnoreCase)
            ? trimmed
            : $"{trimmed}/chat/completions";
    }

    public async Task<string?> TryAnalyzeMealImageAsync(
        string base64Image,
        string mimeType,
        string mealType,
        string? hintText,
        CancellationToken cancellationToken = default)
    {
        var geminiKey = Environment.GetEnvironmentVariable("GEMINI_API_KEY") ?? _configuration["AI:GeminiApiKey"];
        var openRouterKey = Environment.GetEnvironmentVariable("OPENROUTER_API_KEY");
        var nvidiaKey = Environment.GetEnvironmentVariable("NVIDIA_API_KEY");
        var genericKey = Environment.GetEnvironmentVariable("AI_API_KEY") ?? _configuration["AI:ApiKey"];
        var freeLlmKey = Environment.GetEnvironmentVariable("FREELLMAPI_API_KEY");
        var configuredVisionBase = Environment.GetEnvironmentVariable("AI_VISION_BASE_URL")
            ?? Environment.GetEnvironmentVariable("AI_BASE_URL")
            ?? _configuration["AI:BaseUrl"];

        string? apiKey = null;
        string? baseUrl = null;
        string model = "gpt-4o-mini";

        if (!string.IsNullOrWhiteSpace(geminiKey))
        {
            apiKey = geminiKey;
            baseUrl = "https://generativelanguage.googleapis.com/v1beta/openai";
            model = Environment.GetEnvironmentVariable("GEMINI_VISION_MODEL")
                ?? Environment.GetEnvironmentVariable("AI_VISION_MODEL")
                ?? "gemini-2.5-flash";
        }
        else if (!string.IsNullOrWhiteSpace(nvidiaKey))
        {
            apiKey = nvidiaKey;
            baseUrl = "https://integrate.api.nvidia.com/v1";
            model = Environment.GetEnvironmentVariable("AI_VISION_MODEL") ?? "nvidia/nemotron-3.5-super-vl-120b-a12b";
        }
        else if (!string.IsNullOrWhiteSpace(openRouterKey))
        {
            apiKey = openRouterKey;
            baseUrl = "https://openrouter.ai/api/v1";
            model = Environment.GetEnvironmentVariable("AI_VISION_MODEL") ?? "meta-llama/llama-3.2-11b-vision-instruct";
        }
        else if (!string.IsNullOrWhiteSpace(genericKey) && !string.IsNullOrWhiteSpace(configuredVisionBase))
        {
            apiKey = genericKey;
            baseUrl = configuredVisionBase;
            model = Environment.GetEnvironmentVariable("AI_VISION_MODEL")
                ?? Environment.GetEnvironmentVariable("AI_MODEL")
                ?? _configuration["AI:Model"]
                ?? "gpt-4o-mini";
        }
        else if (!string.IsNullOrWhiteSpace(freeLlmKey) && !string.IsNullOrWhiteSpace(configuredVisionBase))
        {
            apiKey = freeLlmKey;
            baseUrl = configuredVisionBase;
            model = Environment.GetEnvironmentVariable("AI_VISION_MODEL")
                ?? Environment.GetEnvironmentVariable("AI_MODEL")
                ?? "gpt-4o-mini";
        }

        if (string.IsNullOrWhiteSpace(apiKey) || string.IsNullOrWhiteSpace(baseUrl))
            return null;

        var endpoint = NormalizeChatCompletionsEndpoint(baseUrl);

        var systemPrompt =
            "You inspect meal photos for FitForge. Respond ONLY with a raw JSON array (no markdown fences) of the actual dishes visible in the photo: " +
            "[{\"name\":\"Chicken Biryani\",\"portionLabel\":\"1 serving\",\"grams\":250,\"calories\":420,\"protein\":24,\"carbs\":48,\"fat\":14,\"confidence\":0.92}]. " +
            "Estimate total calories, protein, carbs, and fat for the listed grams. For portionLabel use a short label like '1 serving', '1 katori', '1 roti', '1 whole egg', or '100g' without parenthetical gram weights. " +
            "Do NOT output plain curd as a standalone default suggestion.";
        var userText = string.IsNullOrWhiteSpace(hintText)
            ? $"Identify every dish visible in this {mealType} plate and estimate nutrition macros cleanly."
            : $"Identify every dish visible in this {mealType} plate (user note: {hintText}) and estimate nutrition macros cleanly.";

        try
        {
            var client = _httpClientFactory.CreateClient("AIClient");
            using var req = new HttpRequestMessage(HttpMethod.Post, endpoint);
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);

            var cleanMime = string.Equals(mimeType, "image/jpg", StringComparison.OrdinalIgnoreCase)
                ? "image/jpeg"
                : (string.IsNullOrWhiteSpace(mimeType) ? "image/jpeg" : mimeType.Trim());
            var dataUri = $"data:{cleanMime};base64,{base64Image}";
            var body = new Dictionary<string, object>
            {
                ["model"] = model,
                ["max_tokens"] = 900,
                ["messages"] = new object[]
                {
                    new { role = "system", content = systemPrompt },
                    new
                    {
                        role = "user",
                        content = new object[]
                        {
                            new { type = "text", text = userText },
                            new { type = "image_url", image_url = new { url = dataUri } }
                        }
                    }
                }
            };
            if (endpoint.Contains("nvidia.com", StringComparison.OrdinalIgnoreCase))
            {
                body["chat_template_kwargs"] = new Dictionary<string, object> { ["enable_thinking"] = false };
            }
            req.Content = JsonContent.Create(body);

            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(20));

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
            // Vision provider unavailable or timed out; caller handles fallback/error explicitly.
        }

        return null;
    }

    private async Task<string?> SendChatRequestAsync(
        string endpoint,
        string? bearerKey,
        string model,
        string systemPrompt,
        IReadOnlyList<AIChatMessageInput> historyMessages,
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

            var payloadMessages = new List<object>(historyMessages.Count + 1)
            {
                new { role = "system", content = systemPrompt }
            };
            foreach (var m in historyMessages)
            {
                var role = m.Role is "assistant" or "user" ? m.Role : "user";
                payloadMessages.Add(new { role, content = m.Content });
            }

            var body = new Dictionary<string, object>
            {
                ["model"] = model,
                ["messages"] = payloadMessages,
                ["max_tokens"] = 700
            };
            if (endpoint.Contains("nvidia.com", StringComparison.OrdinalIgnoreCase))
            {
                body["chat_template_kwargs"] = new Dictionary<string, object> { ["enable_thinking"] = false };
            }

            req.Content = JsonContent.Create(body);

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
