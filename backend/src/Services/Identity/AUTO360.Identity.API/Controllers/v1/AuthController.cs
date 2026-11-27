using System.Security.Cryptography;
using System.Text;
using AUTO360.BuildingBlocks.Security;
using AUTO360.BuildingBlocks.Web;
using AUTO360.Identity.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AUTO360.Identity.API.Controllers.v1;

[ApiController]
[Route("api/v1/auth")]
public sealed class AuthController(
    IAuthService authService,
    ICurrentUserContext currentUser,
    IHostEnvironment environment) : ControllerBase
{
    public const string RefreshCookieName = "auto360_rt";
    public const string CsrfCookieName = "XSRF-TOKEN";
    public const string CsrfHeaderName = "X-XSRF-TOKEN";

    [HttpPost("register")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(UserProfileDto), StatusCodes.Status201Created)]
    public async Task<ActionResult<UserProfileDto>> Register([FromBody] RegisterRequest req, CancellationToken ct)
    {
        var profile = await authService.RegisterAsync(req, HttpContext.Connection.RemoteIpAddress?.ToString(), ct);
        return CreatedAtAction(nameof(Me), profile);
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AuthTokenResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<AuthTokenResponse>> Login([FromBody] LoginRequest req, CancellationToken ct)
    {
        var session = await authService.LoginAsync(req, HttpContext.Connection.RemoteIpAddress?.ToString(), ct);
        AppendSessionCookies(session);
        return Ok(session.Response);
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AuthTokenResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<AuthTokenResponse>> Refresh(CancellationToken ct)
    {
        ValidateCsrfDoubleSubmit();
        var rawToken = Request.Cookies[RefreshCookieName]
            ?? throw new UnauthorizedException("REFRESH_TOKEN_MISSING", "Không tìm thấy refresh token cookie.");

        var session = await authService.RefreshAsync(rawToken, HttpContext.Connection.RemoteIpAddress?.ToString(), ct);
        AppendSessionCookies(session);
        return Ok(session.Response);
    }

    [HttpPost("logout")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        if (Request.Cookies.ContainsKey(RefreshCookieName))
        {
            ValidateCsrfDoubleSubmit();
            await authService.LogoutAsync(Request.Cookies[RefreshCookieName], HttpContext.Connection.RemoteIpAddress?.ToString(), ct);
        }

        var secure = !environment.IsDevelopment() || Request.IsHttps;
        Response.Cookies.Delete(RefreshCookieName, new CookieOptions
        {
            Path = "/api/v1/auth",
            HttpOnly = true,
            Secure = secure,
            SameSite = SameSiteMode.Strict
        });
        Response.Cookies.Delete(CsrfCookieName, new CookieOptions
        {
            Path = "/",
            HttpOnly = false,
            Secure = secure,
            SameSite = SameSiteMode.Strict
        });
        return NoContent();
    }

    [HttpGet("me")]
    [Authorize]
    [ProducesResponseType(typeof(UserProfileDto), StatusCodes.Status200OK)]
    public async Task<ActionResult<UserProfileDto>> Me(CancellationToken ct)
    {
        var userId = currentUser.UserId
            ?? throw new UnauthorizedException("INVALID_TOKEN", "Không xác định được người dùng từ JWT.");
        return Ok(await authService.GetProfileAsync(userId, ct));
    }

    private void AppendSessionCookies(IssuedSession session)
    {
        var secure = !environment.IsDevelopment() || Request.IsHttps;
        Response.Cookies.Append(RefreshCookieName, session.RawRefreshToken, new CookieOptions
        {
            HttpOnly = true,
            Secure = secure,
            SameSite = SameSiteMode.Strict,
            Path = "/api/v1/auth",
            Expires = session.RefreshExpiresAtUtc
        });
        Response.Cookies.Append(CsrfCookieName, session.CsrfToken, new CookieOptions
        {
            HttpOnly = false,
            Secure = secure,
            SameSite = SameSiteMode.Strict,
            Path = "/",
            Expires = session.RefreshExpiresAtUtc
        });
    }

    private void ValidateCsrfDoubleSubmit()
    {
        var cookieToken = Request.Cookies[CsrfCookieName];
        var headerToken = Request.Headers[CsrfHeaderName].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(cookieToken) || string.IsNullOrWhiteSpace(headerToken))
        {
            throw new ForbiddenException("Xác thực CSRF token không hợp lệ.");
        }

        var cookieBytes = Encoding.UTF8.GetBytes(cookieToken);
        var headerBytes = Encoding.UTF8.GetBytes(headerToken);
        if (cookieBytes.Length != headerBytes.Length
            || !CryptographicOperations.FixedTimeEquals(cookieBytes, headerBytes))
        {
            throw new ForbiddenException("Xác thực CSRF token không hợp lệ.");
        }
    }
}
