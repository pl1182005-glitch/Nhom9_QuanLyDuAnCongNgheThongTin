import http from 'node:http';
import { existsSync } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import httpProxy from 'http-proxy';
import next from 'next';

const args = process.argv.slice(2);
function getArg(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1]) return args[idx + 1];
  return fallback;
}

const isProd = args.includes('--prod') || process.env.NODE_ENV === 'production';
const hostname = getArg('--host', process.env.HOST || 'localhost');
const port = Number(getArg('--port', process.env.PORT || '5173'));
const gatewayTarget = (
  process.env.GATEWAY_TARGET ||
  process.env.VITE_GATEWAY_TARGET ||
  'http://localhost:5000'
).replace(/\/$/, '');

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const adminOutDir = resolve(__dirname, '../admin/out');
const adminDistDir = resolve(__dirname, '../admin/dist');

const PROXY_PREFIXES = ['/api', '/health', '/gateway', '/storage', '/hubs'];

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function isGatewayPath(pathname) {
  return PROXY_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function resolveAdminRoot() {
  if (existsSync(resolve(adminOutDir, 'index.html'))) return adminOutDir;
  if (existsSync(resolve(adminDistDir, 'index.html'))) return adminDistDir;
  return null;
}

async function tryServeAdmin(req, res, pathname, queryString) {
  if (pathname !== '/admin' && !pathname.startsWith('/admin/')) return false;

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return true;
  }

  if (pathname === '/admin') {
    res.writeHead(308, { Location: `/admin/${queryString}` }).end();
    return true;
  }

  let relPath;
  try {
    relPath = decodeURIComponent(pathname.slice('/admin/'.length));
  } catch {
    res.writeHead(400).end();
    return true;
  }

  const trimmed = relPath.replace(/\/+$/, '');
  const segments = trimmed ? trimmed.split('/') : [];
  if (
    relPath.startsWith('/') ||
    /[\\:\0]/.test(relPath) ||
    segments.some((s) => s === '..' || /[. ]$/.test(s))
  ) {
    res.writeHead(404).end();
    return true;
  }

  const adminRoot = resolveAdminRoot();
  if (!adminRoot) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Admin portal build unavailable.');
    return true;
  }

  const isAsset =
    segments[0] === '_next' ||
    segments[0] === 'assets' ||
    segments.some((s) => s.includes('.'));

  const candidates = [];
  if (isAsset) {
    candidates.push(relPath);
  } else if (!trimmed) {
    candidates.push('index.html');
  } else {
    candidates.push(`${trimmed}/index.html`, `${trimmed}.html`, 'index.html');
  }

  try {
    const canonicalRoot = await realpath(adminRoot);
    for (const candidate of candidates) {
      const target = resolve(canonicalRoot, candidate);
      try {
        const info = await stat(target);
        if (!info.isFile()) continue;
        const canonicalTarget = await realpath(target);
        const inside = relative(canonicalRoot, canonicalTarget);
        if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
          res.writeHead(404).end();
          return true;
        }
        const content = await readFile(canonicalTarget);
        const ext = extname(canonicalTarget).toLowerCase();
        const isImmutable =
          pathname.startsWith('/admin/_next/static/') || pathname.startsWith('/admin/assets/');
        res
          .writeHead(200, {
            'Cache-Control': isImmutable ? 'public, max-age=31536000, immutable' : 'no-cache',
            'Content-Type': CONTENT_TYPES[ext] ?? 'application/octet-stream',
            'X-Content-Type-Options': 'nosniff',
          })
          .end(req.method === 'HEAD' ? undefined : content);
        return true;
      } catch {
        // Try next candidate
      }
    }
    res.writeHead(isAsset ? 404 : 503).end();
    return true;
  } catch {
    res.writeHead(503).end();
    return true;
  }
}

const proxy = httpProxy.createProxyServer({
  target: gatewayTarget,
  changeOrigin: true,
  ws: true,
  xfwd: true,
});

proxy.on('error', (err, _req, res) => {
  if (res && typeof res.writeHead === 'function' && !res.headersSent) {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        status: 502,
        title: 'Gateway Unavailable',
        detail: `Could not reach AUTO360 Gateway at ${gatewayTarget}: ${err.message}`,
      }),
    );
  }
});

const app = next({ dev: !isProd, dir: __dirname, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();
const nextUpgradeHandler = typeof app.getUpgradeHandler === 'function' ? app.getUpgradeHandler() : null;

const server = http.createServer(async (req, res) => {
  const rawUrl = req.url || '/';
  const qIndex = rawUrl.indexOf('?');
  const pathname = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex);
  const queryString = qIndex === -1 ? '' : rawUrl.slice(qIndex);

  if (isGatewayPath(pathname)) {
    proxy.web(req, res, { target: gatewayTarget });
    return;
  }

  if (await tryServeAdmin(req, res, pathname, queryString)) {
    return;
  }

  return handle(req, res);
});

server.on('upgrade', (req, socket, head) => {
  const rawUrl = req.url || '/';
  const pathname = rawUrl.split('?')[0];
  if (pathname === '/hubs' || pathname.startsWith('/hubs/')) {
    proxy.ws(req, socket, head, { target: gatewayTarget });
    return;
  }
  if (nextUpgradeHandler) {
    nextUpgradeHandler(req, socket, head);
  }
});

const listenHost = hostname === 'localhost' ? '127.0.0.1' : hostname;
let ipv6Server = null;

server.listen(port, listenHost, () => {
  console.log(
    `[AUTO360-Web] Next.js (${isProd ? 'production' : 'development'}) ready on http://${hostname}:${port}/ (Admin: /admin/, Gateway: ${gatewayTarget})`,
  );
});

if (hostname === 'localhost') {
  ipv6Server = http.createServer((req, res) => server.emit('request', req, res));
  ipv6Server.on('upgrade', (req, socket, head) => server.emit('upgrade', req, socket, head));
  ipv6Server.on('error', () => {
    // Ignore if IPv6 loopback is unavailable
  });
  ipv6Server.listen(port, '::1');
}

const shutdown = () => {
  ipv6Server?.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
