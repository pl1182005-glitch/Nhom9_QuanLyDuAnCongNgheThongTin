using AUTO360.Application.Modules.System;
using Microsoft.AspNetCore.Mvc;

namespace AUTO360.API.Controllers.v1;

[ApiController]
[Route("api/v1/system")]
public sealed class SystemStatusController(ISystemStatusService systemStatusService) : ControllerBase
{
    [HttpGet("overview")]
    [ProducesResponseType(typeof(SystemOverviewDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<SystemOverviewDto>> GetOverview(CancellationToken ct) =>
        Ok(await systemStatusService.GetOverviewAsync(ct));

    [HttpGet("brands-preview")]
    [ProducesResponseType(typeof(IReadOnlyList<BrandPreviewDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<BrandPreviewDto>>> GetBrandsPreview(CancellationToken ct) =>
        Ok(await systemStatusService.GetBrandsPreviewAsync(ct));
}
