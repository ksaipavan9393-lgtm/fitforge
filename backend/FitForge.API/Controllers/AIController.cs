using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using FitForge.Application.AI;
using FitForge.Infrastructure;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace FitForge.API.Controllers;

[ApiController]
[Route("api/ai")]
[Authorize]
public class AIController : ControllerBase
{
    private readonly FitForgeDbContext _context;
    private readonly IAIService _aiService;

    public AIController(FitForgeDbContext context, IAIService aiService)
    {
        _context = context;
        _aiService = aiService;
    }

    private int GetAuthenticatedUserId()
    {
        var raw = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!int.TryParse(raw, out var id) || id <= 0)
            throw new UnauthorizedAccessException("User must be authenticated.");
        return id;
    }

    public record CreateConversationRequest([MaxLength(120)] string? Title);
    public record SendMessageRequest([MaxLength(64)] string? Role, [Required, MaxLength(2000)] string? Content);
    public record ChatRequest(int? ConversationId, [Required, MaxLength(2000)] string Message, string? Context);

    [HttpPost("chat")]
    [EnableRateLimiting("ai")]
    public async Task<IActionResult> Chat([FromBody] ChatRequest request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var userId = GetAuthenticatedUserId();
        var message = request.Message?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(message))
            return BadRequest(new { error = "Message is required" });

        var result = await _aiService.ChatAsync(userId, request.ConversationId, message, null, cancellationToken);
        return Ok(new
        {
            conversationId = result.ConversationId,
            reply = result.Reply,
            assistantContent = result.Reply,
            source = result.Source
        });
    }

    [HttpPost("conversations")]
    public async Task<IActionResult> CreateConversation([FromBody] CreateConversationRequest? request)
    {
        var userId = GetAuthenticatedUserId();
        var conversation = new Domain.AIConversation
        {
            Title = string.IsNullOrWhiteSpace(request?.Title) ? "New Conversation" : request.Title.Trim(),
            Provider = "fitforge-coach",
            Model = "hybrid-coach",
            UserId = userId
        };

        _context.AIConversations.Add(conversation);
        await _context.SaveChangesAsync();

        return Ok(new { id = conversation.Id, title = conversation.Title });
    }

    [HttpGet("conversations")]
    public async Task<IActionResult> GetConversations()
    {
        var userId = GetAuthenticatedUserId();
        var convos = await _context.AIConversations
            .AsNoTracking()
            .Where(c => !c.IsDeleted && c.UserId == userId)
            .Select(c => new
            {
                id = c.Id,
                title = c.Title,
                provider = c.Provider,
                model = c.Model,
                archived = c.IsArchived,
                messages = c.AIChatMessages.Count
            })
            .ToListAsync();

        return Ok(convos);
    }

    [HttpGet("conversations/{conversationId}/messages")]
    public async Task<IActionResult> GetMessages(int conversationId)
    {
        var userId = GetAuthenticatedUserId();
        var ownsConversation = await _context.AIConversations
            .AnyAsync(c => c.Id == conversationId && c.UserId == userId && !c.IsDeleted);
        if (!ownsConversation)
            return NotFound();

        var messages = await _context.AIChatMessages
            .AsNoTracking()
            .Where(m => m.AIConversationId == conversationId)
            .OrderBy(m => m.CreatedOn)
            .Take(50)
            .Select(m => new
            {
                id = m.Id,
                role = m.Role,
                content = m.Content,
                visited = m.IsVisited,
                created = m.CreatedOn
            })
            .ToListAsync();

        return Ok(messages);
    }

    [HttpPost("conversations/{conversationId}/messages")]
    [EnableRateLimiting("ai")]
    public async Task<IActionResult> SendMessage(int conversationId, [FromBody] SendMessageRequest request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        var userId = GetAuthenticatedUserId();
        var content = request.Content?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(content))
            return BadRequest(new { error = "Message content is required" });

        var result = await _aiService.ChatAsync(userId, conversationId, content, null, cancellationToken);
        return Ok(new
        {
            userRole = string.IsNullOrWhiteSpace(request.Role) ? "user" : request.Role.Trim(),
            userContent = content,
            assistantContent = result.Reply,
            conversationId = result.ConversationId
        });
    }

    [HttpGet("conversations/{conversationId}/summary")]
    public async Task<IActionResult> GetConversationSummary(int conversationId)
    {
        var userId = GetAuthenticatedUserId();
        var conversation = await _context.AIConversations
            .AsNoTracking()
            .Include(c => c.AIChatMessages)
            .FirstOrDefaultAsync(c => c.Id == conversationId && c.UserId == userId && !c.IsDeleted);

        if (conversation == null)
            return NotFound();

        return Ok(new
        {
            id = conversation.Id,
            title = conversation.Title,
            provider = conversation.Provider,
            model = conversation.Model,
            messages = conversation.AIChatMessages.Count,
            archived = conversation.IsArchived
        });
    }
}
