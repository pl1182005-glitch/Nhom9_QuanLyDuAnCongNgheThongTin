using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using AUTO360.BuildingBlocks.Contracts.Events;
using AUTO360.BuildingBlocks.Observability;
using AUTO360.BuildingBlocks.Security;
using AUTO360.Identity.API.Persistence;
using AUTO360.Identity.API.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace AUTO360.Microservices.Tests;

[Collection(MicroservicesCollection.Name)]
public sealed class IdentityAndGatewayTests(MicroservicesTestFixture fixture)
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    private readonly IdentityApiFactory _identityFactory = fixture.Identity;
    private readonly GatewayApiFactory _gatewayFactory = fixture.Gateway;

    [Fact]
    public async Task Gateway_Health_And_Info_Expose_SecurityHeaders_And_CorrelationId()
    {
        using var client = _gatewayFactory.CreateClient();

        var liveResp = await client.GetAsync("/health/live");
        Assert.Equal(HttpStatusCode.OK, liveResp.StatusCode);

        const string expectedCorrId = "auto360-gw-corr-2026";
        using var infoReq = new HttpRequestMessage(HttpMethod.Get, "/gateway/info");
        infoReq.Headers.Add(CorrelationIdMiddleware.HeaderName, expectedCorrId);

        var infoResp = await client.SendAsync(infoReq);
        Assert.Equal(HttpStatusCode.OK, infoResp.StatusCode);
        Assert.True(infoResp.Headers.TryGetValues(CorrelationIdMiddleware.HeaderName, out var corrValues));
        Assert.Equal(expectedCorrId, corrValues.Single());

        Assert.Equal("nosniff", infoResp.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", infoResp.Headers.GetValues("X-Frame-Options").Single());
        Assert.Contains("strict-origin-when-cross-origin", infoResp.Headers.GetValues("Referrer-Policy").Single());

        var json = await infoResp.Content.ReadAsStringAsync();
        Assert.Contains("YARP Reverse Proxy", json);
        Assert.Contains("/api/v1/auth -> Identity.API", json);
        Assert.Contains("/api/v1/cars -> Catalog.API", json);

        // Gateway Edge Security: invalid Bearer token rejected immediately with 401 INVALID_TOKEN + Security Headers intact!
        using var badJwtReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/brands");
        badJwtReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", "not.a.valid.jwt");
        var badJwtResp = await client.SendAsync(badJwtReq);
        Assert.Equal(HttpStatusCode.Unauthorized, badJwtResp.StatusCode);
        Assert.Contains("INVALID_TOKEN", await badJwtResp.Content.ReadAsStringAsync());
        Assert.Equal("nosniff", badJwtResp.Headers.GetValues("X-Content-Type-Options").Single());

        // Gateway AuthorizationPolicy="default": unauthenticated /api/v1/roles rejected at Gateway edge (401)
        var unauthGatewayRoles = await client.GetAsync("/api/v1/roles");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthGatewayRoles.StatusCode);
    }

    [Fact]
    public async Task Identity_CreateRole_Blocks_SelfPrivilegeEscalation_With_403()
    {
        using var client = _identityFactory.CreateClient();
        var demoPassword = _identityFactory.GetRequiredDemoPassword();

        // Mint a SuperAdmin token, create a temporary role with ONLY role.manage, and test escalation via IdentityAdminService directly
        using var scope = _identityFactory.Services.CreateScope();
        var adminSvc = scope.ServiceProvider.GetRequiredService<IIdentityAdminService>();
        var limitedActor = new LimitedRoleManagerActor(Guid.CreateVersion7(), "limited@auto360.test", [PermissionCodes.RoleManage]);

        // Attempt to create a role containing system.manage (which limitedActor does NOT possess) -> ForbiddenException!
        await Assert.ThrowsAsync<AUTO360.BuildingBlocks.Web.ForbiddenException>(() =>
            adminSvc.CreateRoleAsync(
                new CreateRoleRequest($"Escalated_{Guid.NewGuid():N}", "Should fail", [PermissionCodes.RoleManage, PermissionCodes.SystemManage]),
                limitedActor, "127.0.0.1"));

        // Also ensure SuperAdmin cannot strip core permissions from SuperAdmin system role
        var adminLogin = await client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest("superadmin@auto360.local", demoPassword));
        Assert.Equal(HttpStatusCode.OK, adminLogin.StatusCode);
        var adminAuth = await adminLogin.Content.ReadFromJsonAsync<AuthTokenResponse>(JsonOpts);

        using var rolesReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/roles");
        rolesReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminAuth!.AccessToken);
        var roles = await (await client.SendAsync(rolesReq)).Content.ReadFromJsonAsync<List<RoleDto>>(JsonOpts);
        var superRole = roles!.Single(r => r.Name == RoleNames.SuperAdmin);

        using var stripReq = new HttpRequestMessage(HttpMethod.Put, $"/api/v1/roles/{superRole.Id}/permissions")
        {
            Content = JsonContent.Create(new UpdateRolePermissionsRequest([PermissionCodes.BrandView]))
        };
        stripReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminAuth.AccessToken);
        var stripResp = await client.SendAsync(stripReq);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, stripResp.StatusCode);
        Assert.Contains("SUPER_ADMIN_CORE_PERMISSIONS_REQUIRED", await stripResp.Content.ReadAsStringAsync());
    }

    private sealed class LimitedRoleManagerActor(Guid userId, string email, string[] permissions) : ICurrentUserContext
    {
        public Guid? UserId => userId;
        public string? Email => email;
        public bool IsAuthenticated => true;
        public IReadOnlyCollection<string> Roles => ["LimitedRoleAdmin"];
        public IReadOnlyCollection<string> Permissions => permissions;
        public IReadOnlyCollection<Guid> AssignedShowroomIds => [];
        public bool HasPermission(string permission) => permissions.Contains(permission, StringComparer.Ordinal);
    }

    [Fact]
    public async Task Identity_Register_Assigns_Customer_Only_And_Writes_Outbox_Atomically()
    {
        using var client = _identityFactory.CreateClient();
        var uniqueEmail = $"mt.reg.{Guid.NewGuid():N}@auto360.test";
        var corrId = $"corr-reg-{Guid.NewGuid():N}";

        Guid? createdUserId = null;
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/register")
            {
                Content = JsonContent.Create(new RegisterRequest(
                    uniqueEmail, "Auto360@Test2026!", "Nguyễn Kiểm Thử", "0909123456"))
            };
            req.Headers.Add(CorrelationIdMiddleware.HeaderName, corrId);

            var resp = await client.SendAsync(req);
            Assert.Equal(HttpStatusCode.Created, resp.StatusCode);

            var profile = await resp.Content.ReadFromJsonAsync<UserProfileDto>(JsonOpts);
            Assert.NotNull(profile);
            createdUserId = profile.Id;
            Assert.Equal(uniqueEmail, profile.Email);
            Assert.Equal([RoleNames.Customer], profile.Roles);
            Assert.Empty(profile.Permissions);

            using var scope = _identityFactory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<IdentityServiceDbContext>();

            var outboxRow = await db.OutboxMessages.AsNoTracking()
                .SingleOrDefaultAsync(m =>
                    m.EventType == EventRoutingKeys.UserRegisteredV1 &&
                    m.CorrelationId == corrId);
            Assert.NotNull(outboxRow);
            Assert.Contains(uniqueEmail, outboxRow.PayloadJson);
        }
        finally
        {
            if (createdUserId.HasValue)
            {
                await CleanupTestUserAsync(createdUserId.Value, corrId);
            }
        }
    }

    [Fact]
    public async Task Identity_Login_RefreshRotation_Csrf_And_TokenReuseDetection_Work_EndToEnd()
    {
        using var client = _identityFactory.CreateClient(new Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactoryClientOptions
        {
            HandleCookies = false
        });

        var email = $"mt.rot.{Guid.NewGuid():N}@auto360.test";
        const string password = "Auto360@Rotate2026!";
        var regCorr = $"corr-rot-{Guid.NewGuid():N}";
        Guid? userId = null;

        try
        {
            // 1. Register dedicated test account
            using var regReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/register")
            {
                Content = JsonContent.Create(new RegisterRequest(email, password, "Trần Rotation", "0909555666"))
            };
            regReq.Headers.Add(CorrelationIdMiddleware.HeaderName, regCorr);
            var regResp = await client.SendAsync(regReq);
            Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);
            var created = await regResp.Content.ReadFromJsonAsync<UserProfileDto>(JsonOpts);
            userId = created!.Id;

            // 2. Login -> verify JWT + HttpOnly refresh cookie + XSRF cookie
            var loginResp = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, password));
            Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);

            var authBody = await loginResp.Content.ReadFromJsonAsync<AuthTokenResponse>(JsonOpts);
            Assert.NotNull(authBody);
            Assert.False(string.IsNullOrWhiteSpace(authBody.AccessToken));

            var rawRtCookieHeader = HttpTestHelpers.ExtractRawSetCookieHeader(loginResp, "auto360_rt");
            Assert.NotNull(rawRtCookieHeader);
            Assert.Contains("httponly", rawRtCookieHeader, StringComparison.OrdinalIgnoreCase);
            Assert.Contains("samesite=strict", rawRtCookieHeader, StringComparison.OrdinalIgnoreCase);
            Assert.Contains("path=/api/v1/auth", rawRtCookieHeader, StringComparison.OrdinalIgnoreCase);

            var rt1 = HttpTestHelpers.ExtractCookieValue(loginResp, "auto360_rt");
            var csrf1 = HttpTestHelpers.ExtractCookieValue(loginResp, "XSRF-TOKEN");
            Assert.False(string.IsNullOrWhiteSpace(rt1));
            Assert.False(string.IsNullOrWhiteSpace(csrf1));

            // 3. Call /api/v1/auth/me with Bearer token
            using var meReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/auth/me");
            meReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", authBody.AccessToken);
            var meResp = await client.SendAsync(meReq);
            Assert.Equal(HttpStatusCode.OK, meResp.StatusCode);
            var meProfile = await meResp.Content.ReadFromJsonAsync<UserProfileDto>(JsonOpts);
            Assert.Equal(userId, meProfile!.Id);

            // 4. Refresh WITHOUT CSRF header -> 403 Forbidden
            using var noCsrfReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/refresh");
            noCsrfReq.Headers.Add("Cookie", $"auto360_rt={Uri.EscapeDataString(rt1!)}; XSRF-TOKEN={Uri.EscapeDataString(csrf1!)}");
            var noCsrfResp = await client.SendAsync(noCsrfReq);
            Assert.Equal(HttpStatusCode.Forbidden, noCsrfResp.StatusCode);

            // 5. Refresh WITH valid cookie + CSRF double-submit -> rotates to rt2
            using var refreshReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/refresh");
            refreshReq.Headers.Add("Cookie", $"auto360_rt={Uri.EscapeDataString(rt1!)}; XSRF-TOKEN={Uri.EscapeDataString(csrf1!)}");
            refreshReq.Headers.Add("X-XSRF-TOKEN", csrf1!);
            var refreshResp = await client.SendAsync(refreshReq);
            Assert.Equal(HttpStatusCode.OK, refreshResp.StatusCode);

            var rt2 = HttpTestHelpers.ExtractCookieValue(refreshResp, "auto360_rt");
            var csrf2 = HttpTestHelpers.ExtractCookieValue(refreshResp, "XSRF-TOKEN");
            Assert.False(string.IsNullOrWhiteSpace(rt2));
            Assert.NotEqual(rt1, rt2);

            // 6. Replay revoked rt1 -> TOKEN_REUSE_DETECTED (401) revokes ENTIRE family!
            using var replayReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/refresh");
            replayReq.Headers.Add("Cookie", $"auto360_rt={Uri.EscapeDataString(rt1!)}; XSRF-TOKEN={Uri.EscapeDataString(csrf1!)}");
            replayReq.Headers.Add("X-XSRF-TOKEN", csrf1!);
            var replayResp = await client.SendAsync(replayReq);
            Assert.Equal(HttpStatusCode.Unauthorized, replayResp.StatusCode);
            var replayBody = await replayResp.Content.ReadAsStringAsync();
            Assert.Contains("TOKEN_REUSE_DETECTED", replayBody);

            // 7. Previously valid rt2 from same family MUST now also be rejected (401)
            using var familyRevokedReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/refresh");
            familyRevokedReq.Headers.Add("Cookie", $"auto360_rt={Uri.EscapeDataString(rt2!)}; XSRF-TOKEN={Uri.EscapeDataString(csrf2!)}");
            familyRevokedReq.Headers.Add("X-XSRF-TOKEN", csrf2!);
            var familyRevokedResp = await client.SendAsync(familyRevokedReq);
            Assert.Equal(HttpStatusCode.Unauthorized, familyRevokedResp.StatusCode);

            using var scope = _identityFactory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<IdentityServiceDbContext>();
            var hasReuseAudit = await db.AuditLogs.AsNoTracking()
                .AnyAsync(a => a.UserId == userId && a.Action == "REFRESH_TOKEN_REUSE_DETECTED");
            Assert.True(hasReuseAudit);
        }
        finally
        {
            if (userId.HasValue)
            {
                await CleanupTestUserAsync(userId.Value, regCorr);
            }
        }
    }

    [Fact]
    public async Task Identity_Rbac_Enforces_401_403_200_And_Protects_Last_SuperAdmin()
    {
        using var client = _identityFactory.CreateClient();
        var demoPassword = _identityFactory.GetRequiredDemoPassword();

        // 1. Unauthenticated -> 401
        var unauthResp = await client.GetAsync("/api/v1/roles");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthResp.StatusCode);

        // 2. Customer JWT -> 403 on admin RBAC endpoint
        var custLogin = await client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest("khachhang1@auto360.local", demoPassword));
        Assert.Equal(HttpStatusCode.OK, custLogin.StatusCode);
        var custAuth = await custLogin.Content.ReadFromJsonAsync<AuthTokenResponse>(JsonOpts);

        using var custReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/roles");
        custReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", custAuth!.AccessToken);
        var custRolesResp = await client.SendAsync(custReq);
        Assert.Equal(HttpStatusCode.Forbidden, custRolesResp.StatusCode);

        // 3. SuperAdmin JWT -> 200 on roles (8) and permissions (37)
        var adminLogin = await client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest("superadmin@auto360.local", demoPassword));
        Assert.Equal(HttpStatusCode.OK, adminLogin.StatusCode);
        var adminAuth = await adminLogin.Content.ReadFromJsonAsync<AuthTokenResponse>(JsonOpts);

        using var rolesReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/roles");
        rolesReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminAuth!.AccessToken);
        var rolesResp = await client.SendAsync(rolesReq);
        Assert.Equal(HttpStatusCode.OK, rolesResp.StatusCode);
        var roles = await rolesResp.Content.ReadFromJsonAsync<List<RoleDto>>(JsonOpts);
        Assert.NotNull(roles);
        Assert.True(roles.Count >= 8);

        using var permsReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/permissions");
        permsReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminAuth.AccessToken);
        var permsResp = await client.SendAsync(permsReq);
        Assert.Equal(HttpStatusCode.OK, permsResp.StatusCode);
        var perms = await permsResp.Content.ReadFromJsonAsync<List<PermissionDto>>(JsonOpts);
        Assert.NotNull(perms);
        Assert.Equal(37, perms.Count);

        // 4. Attempting to deactivate the sole active SuperAdmin -> 422 LAST_SUPER_ADMIN_PROTECTED
        using var disableReq = new HttpRequestMessage(HttpMethod.Patch, $"/api/v1/users/{adminAuth.User.Id}/status")
        {
            Content = JsonContent.Create(new UpdateUserStatusRequest(false))
        };
        disableReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminAuth.AccessToken);
        var disableResp = await client.SendAsync(disableReq);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, disableResp.StatusCode);
        var problemText = await disableResp.Content.ReadAsStringAsync();
        Assert.Contains("LAST_SUPER_ADMIN_PROTECTED", problemText);
    }

    private async Task CleanupTestUserAsync(Guid userId, string corrId)
    {
        using var scope = _identityFactory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<IdentityServiceDbContext>();
        await db.RefreshTokens.Where(t => t.UserId == userId).ExecuteDeleteAsync();
        await db.AuditLogs.Where(a => a.UserId == userId || a.CorrelationId == corrId).ExecuteDeleteAsync();
        await db.OutboxMessages.Where(m => m.CorrelationId == corrId).ExecuteDeleteAsync();
        await db.UserRoles.Where(ur => ur.UserId == userId).ExecuteDeleteAsync();
        await db.Users.Where(u => u.Id == userId).ExecuteDeleteAsync();
    }
}
