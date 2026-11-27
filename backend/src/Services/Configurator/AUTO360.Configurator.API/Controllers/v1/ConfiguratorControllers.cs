using AUTO360.BuildingBlocks.Security;
using AUTO360.BuildingBlocks.Web;
using AUTO360.Configurator.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AUTO360.Configurator.API.Controllers.v1;

[ApiController]
[Route("api/v1/options")]
public sealed class OptionsController(IConfiguratorService configuratorService) : ControllerBase
{
    [HttpGet("groups")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ConfiguratorCatalogResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<ConfiguratorCatalogResponse>> GetGroups(
        [FromQuery] Guid? variantId, CancellationToken ct) =>
        Ok(await configuratorService.GetOptionCatalogAsync(variantId, ct));
}

[ApiController]
[Route("api/v1/configurations")]
public sealed class ConfigurationsController(
    IConfiguratorService configuratorService,
    ICurrentUserContext currentUser) : ControllerBase
{
    [HttpPost("evaluate")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(CompatibilityEvaluationResult), StatusCodes.Status200OK)]
    public async Task<ActionResult<CompatibilityEvaluationResult>> Evaluate(
        [FromBody] EvaluateConfigurationRequest req, CancellationToken ct) =>
        Ok(await configuratorService.EvaluateAsync(req, ct));

    [HttpPost]
    [AllowAnonymous]
    [ProducesResponseType(typeof(SavedConfigurationDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<SavedConfigurationDto>> Save(
        [FromBody] SaveConfigurationRequest req, CancellationToken ct)
    {
        var saved = await configuratorService.SaveAsync(req, currentUser.UserId, ct);
        return CreatedAtAction(nameof(GetByShareCode), new { shareCode = saved.ShareCode }, saved);
    }

    [HttpGet("share/{shareCode}")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(SavedConfigurationDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SavedConfigurationDto>> GetByShareCode(string shareCode, CancellationToken ct) =>
        Ok(await configuratorService.GetByShareCodeAsync(shareCode, currentUser.UserId, ct));

    [HttpGet("my")]
    [Authorize]
    [ProducesResponseType(typeof(IReadOnlyList<SavedConfigurationDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<SavedConfigurationDto>>> GetMy(CancellationToken ct)
    {
        var userId = currentUser.UserId
            ?? throw new UnauthorizedException("INVALID_TOKEN", "Không xác định được người dùng từ JWT.");
        return Ok(await configuratorService.GetMyConfigurationsAsync(userId, ct));
    }

    [HttpDelete("{id:guid}")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await configuratorService.DeleteAsync(id, currentUser, ct);
        return NoContent();
    }
}
