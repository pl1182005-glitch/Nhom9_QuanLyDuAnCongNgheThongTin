using AUTO360.BuildingBlocks.Security;
using AUTO360.BuildingBlocks.Web;
using AUTO360.Catalog.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AUTO360.Catalog.API.Controllers.v1;

[ApiController]
[Route("api/v1/brands")]
public sealed class BrandsController(ICatalogService catalogService) : ControllerBase
{
    [HttpGet]
    [AllowAnonymous]
    public async Task<ActionResult<IReadOnlyList<BrandDto>>> GetAll(CancellationToken ct) =>
        Ok(await catalogService.GetBrandsAsync(ct));

    [HttpPost]
    [HasPermission(PermissionCodes.BrandCreate)]
    public async Task<ActionResult<BrandDto>> Create([FromBody] CreateBrandRequest req, CancellationToken ct)
    {
        var created = await catalogService.CreateBrandAsync(req, ct);
        return CreatedAtAction(nameof(GetAll), new { id = created.Id }, created);
    }
}

[ApiController]
[Route("api/v1/segments")]
public sealed class SegmentsController(ICatalogService catalogService) : ControllerBase
{
    [HttpGet("lookups")]
    [AllowAnonymous]
    public async Task<IActionResult> GetLookups(CancellationToken ct) =>
        Ok(await catalogService.GetLookupsAsync(ct));
}

[ApiController]
[Route("api/v1/cars")]
public sealed class CarsController(ICatalogService catalogService) : ControllerBase
{
    [HttpGet("summary")]
    [AllowAnonymous]
    public async Task<ActionResult<CatalogSummaryDto>> GetSummary(CancellationToken ct) =>
        Ok(await catalogService.GetSummaryAsync(ct));

    [HttpGet]
    [AllowAnonymous]
    public async Task<ActionResult<PagedResult<CarCardDto>>> GetCars([FromQuery] CarQueryFilter filter, CancellationToken ct) =>
        Ok(await catalogService.GetCarsAsync(filter, ct));

    [HttpGet("{slug}")]
    [AllowAnonymous]
    public async Task<ActionResult<CarDetailDto>> GetBySlug(string slug, CancellationToken ct) =>
        Ok(await catalogService.GetCarBySlugAsync(slug, ct));
}

[ApiController]
[Route("api/v1/variants")]
public sealed class VariantsController(ICatalogService catalogService) : ControllerBase
{
    [HttpGet("{id:guid}")]
    [AllowAnonymous]
    public async Task<ActionResult<VariantPricingLookupDto>> GetPricingLookup(Guid id, CancellationToken ct) =>
        Ok(await catalogService.GetVariantPricingLookupAsync(id, ct));

    [HttpPatch("{id:guid}/price")]
    [HasPermission(PermissionCodes.VehicleUpdate)]
    public async Task<ActionResult<CarVariantDetailDto>> UpdatePrice(
        Guid id, [FromBody] UpdateVariantPriceRequest req, CancellationToken ct) =>
        Ok(await catalogService.UpdateVariantPriceAsync(id, req, ct));
}

[ApiController]
[Route("api/v1/assets3d")]
public sealed class Assets3DController(ICatalogService catalogService) : ControllerBase
{
    [HttpGet("variant/{variantId:guid}")]
    [AllowAnonymous]
    public async Task<ActionResult<Asset3DDetailDto>> GetByVariant(Guid variantId, CancellationToken ct) =>
        Ok(await catalogService.GetActiveAsset3DByVariantAsync(variantId, ct));
}
