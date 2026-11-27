---
name: auto360-security
description: Use when implementing distributed authentication, Identity Service JWT, refresh token rotation, API Gateway validation, per-service dynamic RBAC, branch scoping, service-to-service auth, file uploads, CMS sanitization, or security reviews in AUTO360 Microservices
---

# AUTO360 Distributed Security & RBAC

## Overview
AUTO360 implements **zero-trust distributed security**: Identity Service centrally authenticates users and issues signed JWTs, `AUTO360.Gateway` performs perimeter JWT/CORS/rate-limit enforcement, and **every downstream microservice independently verifies JWTs and enforces its own permission, branch, and resource-ownership policies**.

**Core principle:** Never rely solely on Frontend or API Gateway authorization, never share one blanket Admin privilege across services, and never commit secrets.

## Distributed Auth & Session Contract
1. **Central Identity Service (`auto360_identity_db`):** ASP.NET Core Identity PBKDF2 hashing, Account Lockout (5 failures → 15 min), short-lived JWT Access Token (15 min) with `sub`, `email`, `jti`, `role`, `perm`, `showroom_id` claims, plus opaque Refresh Token Rotation (`SHA-256` hash + `TokenFamilyId` reuse revocation) via `HttpOnly; Secure; SameSite=Strict` cookie.
2. **Gateway Perimeter (`AUTO360.Gateway`):** Validates JWT issuer/audience/signature/expiry, enforces IP/User partitioned rate limiting, fail-closed Production CORS, security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`), and injects `X-Correlation-ID`.
3. **Downstream Service Verification:** Each microservice validates the same JWT signature/issuer/audience/lifetime independently and enforces `[HasPermission("...")]` across its own bounded permissions (`brand.*`, `vehicle.*`, `inventory.*`, `order.*`, `payment.*`, etc.).
4. **Branch & Ownership Isolation:** Staff without `system.all_showrooms` are restricted to their `showroom_id` claims; Customers can only access resources matching `sub == resource.CustomerId` (anti-IDOR).
5. **Service-to-Service Auth:** Internal synchronous endpoints require scoped internal authentication (service JWT / internal API secret from secret store) + correlation propagation.
6. **RBAC Invariants:** Block self-privilege escalation, block disabling/removing the last active `SuperAdmin`, and record `AuditLogs` for all security mutations.

## Input, Upload & Secret Hygiene
- Validate 3D `.glb`/image uploads by allowlist extension, max size, **magic bytes** (`glTF` = `0x46546C67`), GUID storage paths (no `../`), and SHA-256 checksum.
- Sanitize CMS HTML server-side against `<script>`, `<iframe>`, `on*`, and `javascript:`.
- Keep all SQL strings, JWT signing keys, RabbitMQ credentials, and Dev Seed passwords strictly in `.NET User Secrets` / `.env` (git-ignored); never log tokens, cookies, or passwords.
