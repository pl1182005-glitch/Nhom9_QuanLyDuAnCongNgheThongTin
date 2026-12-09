'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const SCHEMA_VERSION = 1;
const LARGE_PUBLIC_ASSET_BYTES = 1024 * 1024;

const ROOT_FILES_BY_TARGET = {
  customer: [
    'package.json',
    'package-lock.json',
    'node_modules/.package-lock.json',
    'next.config.ts',
    'next.config.mjs',
    'next.config.js',
    'tsconfig.json',
    'postcss.config.mjs',
    'postcss.config.js',
    'postcss.config.cjs',
    'tailwind.config.ts',
    'tailwind.config.js',
    'tailwind.config.mjs',
    'next-env.d.ts',
    '.env',
    '.env.local',
    '.env.production',
    '.env.production.local',
  ],
  admin: [
    'package.json',
    'package-lock.json',
    'node_modules/.package-lock.json',
    'next.config.ts',
    'next.config.mjs',
    'next.config.js',
    'tsconfig.json',
    'postcss.config.mjs',
    'postcss.config.js',
    'postcss.config.cjs',
    'tailwind.config.ts',
    'tailwind.config.js',
    'tailwind.config.mjs',
    'next-env.d.ts',
    '.env',
    '.env.local',
    '.env.production',
    '.env.production.local',
  ],
  'backend-node': [
    'package.json',
    'package-lock.json',
    'node_modules/.package-lock.json',
    'tsconfig.json',
    'tsconfig.build.json',
  ],
};

function compareLex(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function toPosix(relPath) {
  return relPath.split(path.sep).join('/');
}

function hashFileStream(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function collectFilesRecursively(rootDir, startSubdir, exclusions, outList) {
  const startAbs = path.join(rootDir, startSubdir);
  if (!fs.existsSync(startAbs)) return;

  const stack = [startAbs];
  while (stack.length > 0) {
    const dir = stack.pop();
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const absPath = path.join(dir, entry.name);
      const relPosix = toPosix(path.relative(rootDir, absPath));
      if (exclusions.some((rx) => rx.test(relPosix))) continue;
      if (entry.isDirectory()) {
        stack.push(absPath);
      } else if (entry.isFile()) {
        outList.push({ absPath, relPosix });
      }
    }
  }
}

function computeInputFingerprint(target, rootDir) {
  const rootFiles = ROOT_FILES_BY_TARGET[target];
  if (!rootFiles) {
    throw new Error(`Unsupported build fingerprint target: ${target}`);
  }

  const exclusions = [
    /(^|\/)\.next(\/|$)/,
    /(^|\/)out(\/|$)/,
    /(^|\/)dist(\/|$)/,
    /(^|\/)\.runtime(\/|$)/,
    /(^|\/)node_modules(\/|$)/,
    /(^|\/)tsconfig\.tsbuildinfo$/,
    /\.log$/i,
  ];

  const tracked = [];
  for (const rel of rootFiles) {
    const absPath = path.join(rootDir, ...rel.split('/'));
    if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      tracked.push({ absPath, relPosix: rel, largeStatAllowed: false });
    }
  }

  const srcFiles = [];
  collectFilesRecursively(rootDir, 'src', exclusions, srcFiles);
  for (const item of srcFiles) {
    tracked.push({ absPath: item.absPath, relPosix: item.relPosix, largeStatAllowed: false });
  }

  if (target === 'customer' || target === 'admin') {
    const publicFiles = [];
    collectFilesRecursively(rootDir, 'public', exclusions, publicFiles);
    for (const item of publicFiles) {
      tracked.push({ absPath: item.absPath, relPosix: item.relPosix, largeStatAllowed: true });
    }
  }

  // Deduplicate by relative POSIX path and sort deterministically.
  const byPath = new Map();
  for (const item of tracked) {
    byPath.set(item.relPosix, item);
  }
  const sortedPaths = Array.from(byPath.keys()).sort(compareLex);

  const hash = crypto.createHash('sha256');
  hash.update(`schema:${SCHEMA_VERSION}\ntarget:${target}\nnode:${process.version}\n`);

  for (const relPosix of sortedPaths) {
    const item = byPath.get(relPosix);
    const st = fs.statSync(item.absPath);
    if (item.largeStatAllowed && st.size > LARGE_PUBLIC_ASSET_BYTES) {
      hash.update(`stat:${relPosix}:${st.size}:${Math.trunc(st.mtimeMs)}\n`);
    } else {
      const contentHash = hashFileStream(item.absPath);
      hash.update(`file:${relPosix}:${st.size}:${contentHash}\n`);
    }
  }

  if (target === 'customer' || target === 'admin') {
    const envKeys = Object.keys(process.env)
      .filter((key) => key.startsWith('NEXT_PUBLIC_'))
      .sort(compareLex);
    for (const key of envKeys) {
      hash.update(`env:${key}=${process.env[key] ?? ''}\n`);
    }
  }

  return {
    fingerprint: hash.digest('hex'),
    fileCount: sortedPaths.length,
  };
}

function directoryHasFiles(dirPath) {
  if (!fs.existsSync(dirPath)) return false;
  const st = fs.statSync(dirPath);
  if (!st.isDirectory()) return false;
  const stack = [dirPath];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.isFile()) return true;
      if (entry.isDirectory()) stack.push(path.join(current, entry.name));
    }
  }
  return false;
}

function inspectCustomerOutput(rootDir) {
  const requiredFiles = [
    '.next/BUILD_ID',
    '.next/routes-manifest.json',
    '.next/app-path-routes-manifest.json',
    '.next/build-manifest.json',
  ];
  for (const rel of requiredFiles) {
    const abs = path.join(rootDir, ...rel.split('/'));
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile() || fs.statSync(abs).size === 0) {
      return { valid: false, missingItem: rel, outputSignature: null };
    }
  }
  const staticDir = path.join(rootDir, '.next', 'static');
  if (!directoryHasFiles(staticDir)) {
    return { valid: false, missingItem: '.next/static', outputSignature: null };
  }

  const hash = crypto.createHash('sha256');
  for (const rel of requiredFiles) {
    const abs = path.join(rootDir, ...rel.split('/'));
    hash.update(`${rel}:${hashFileStream(abs)}\n`);
  }
  return { valid: true, missingItem: null, outputSignature: hash.digest('hex') };
}

function inspectAdminOutput(rootDir) {
  const requiredFiles = ['out/index.html', 'out/login/index.html'];
  for (const rel of requiredFiles) {
    const abs = path.join(rootDir, ...rel.split('/'));
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile() || fs.statSync(abs).size === 0) {
      return { valid: false, missingItem: rel, outputSignature: null };
    }
  }
  const staticDir = path.join(rootDir, 'out', '_next', 'static');
  if (!directoryHasFiles(staticDir)) {
    return { valid: false, missingItem: 'out/_next/static', outputSignature: null };
  }

  const staticFiles = [];
  collectFilesRecursively(rootDir, path.join('out', '_next', 'static'), [], staticFiles);
  staticFiles.sort((a, b) => compareLex(a.relPosix, b.relPosix));

  const hash = crypto.createHash('sha256');
  for (const rel of requiredFiles) {
    const abs = path.join(rootDir, ...rel.split('/'));
    hash.update(`${rel}:${hashFileStream(abs)}\n`);
  }
  for (const item of staticFiles) {
    const st = fs.statSync(item.absPath);
    hash.update(`${item.relPosix}:${st.size}\n`);
  }
  return { valid: true, missingItem: null, outputSignature: hash.digest('hex') };
}

function inspectBackendOutput(rootDir) {
  const servicesJsonPath = path.join(rootDir, 'src', 'common', 'services.json');
  if (!fs.existsSync(servicesJsonPath)) {
    return { valid: false, missingItem: 'src/common/services.json', outputSignature: null };
  }
  const services = JSON.parse(fs.readFileSync(servicesJsonPath, 'utf8'));
  const serviceIds = Object.keys(services).sort(compareLex);
  if (serviceIds.length === 0) {
    return { valid: false, missingItem: 'dist/services/*', outputSignature: null };
  }

  const hash = crypto.createHash('sha256');
  for (const id of serviceIds) {
    const rel = `dist/services/${id}/main.js`;
    const abs = path.join(rootDir, ...rel.split('/'));
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile() || fs.statSync(abs).size === 0) {
      return { valid: false, missingItem: rel, outputSignature: null };
    }
    const st = fs.statSync(abs);
    hash.update(`${id}:${st.size}:${Math.trunc(st.mtimeMs)}\n`);
  }
  return { valid: true, missingItem: null, outputSignature: hash.digest('hex') };
}

function inspectOutput(target, rootDir) {
  if (target === 'customer') return inspectCustomerOutput(rootDir);
  if (target === 'admin') return inspectAdminOutput(rootDir);
  if (target === 'backend-node') return inspectBackendOutput(rootDir);
  throw new Error(`Unsupported build fingerprint target: ${target}`);
}

function readCache(cacheFile) {
  if (!fs.existsSync(cacheFile)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    if (!parsed || parsed.schemaVersion !== SCHEMA_VERSION) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCacheAtomic(cacheFile, payload) {
  const dir = path.dirname(cacheFile);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = `${cacheFile}.${process.pid}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tempPath, cacheFile);
}

function runCli() {
  const [, , action, target, rootDirArg, cacheFileArg] = process.argv;
  if (!action || !target || !rootDirArg || !cacheFileArg || !['check', 'save'].includes(action)) {
    console.error('Usage: BuildFingerprint.cjs <check|save> <customer|admin|backend-node> <rootDir> <cacheFile>');
    process.exit(1);
  }

  const startMs = Date.now();
  const rootDir = path.resolve(rootDirArg);
  const cacheFile = path.resolve(cacheFileArg);

  const output = inspectOutput(target, rootDir);
  const input = computeInputFingerprint(target, rootDir);
  const durationMs = Date.now() - startMs;

  if (action === 'save') {
    if (!output.valid) {
      console.error(`Cannot save build fingerprint for ${target}: missing ${output.missingItem}`);
      process.exit(1);
    }
    const payload = {
      schemaVersion: SCHEMA_VERSION,
      target,
      fingerprint: input.fingerprint,
      outputSignature: output.outputSignature,
      fileCount: input.fileCount,
      builtAt: new Date().toISOString(),
    };
    writeCacheAtomic(cacheFile, payload);
    console.log(
      JSON.stringify({
        target,
        action: 'saved',
        fingerprint: input.fingerprint,
        outputSignature: output.outputSignature,
        fileCount: input.fileCount,
        durationMs: Date.now() - startMs,
      }),
    );
    return;
  }

  if (!output.valid) {
    console.log(
      JSON.stringify({
        target,
        action: 'rebuild',
        reason: `build output missing (${output.missingItem})`,
        fingerprint: input.fingerprint,
        outputSignature: null,
        fileCount: input.fileCount,
        durationMs,
      }),
    );
    return;
  }

  const cached = readCache(cacheFile);
  if (!cached) {
    console.log(
      JSON.stringify({
        target,
        action: 'rebuild',
        reason: 'no cached build fingerprint',
        fingerprint: input.fingerprint,
        outputSignature: output.outputSignature,
        fileCount: input.fileCount,
        durationMs,
      }),
    );
    return;
  }

  if (cached.fingerprint !== input.fingerprint) {
    console.log(
      JSON.stringify({
        target,
        action: 'rebuild',
        reason: 'inputs changed',
        fingerprint: input.fingerprint,
        outputSignature: output.outputSignature,
        fileCount: input.fileCount,
        durationMs,
      }),
    );
    return;
  }

  if (cached.outputSignature !== output.outputSignature) {
    console.log(
      JSON.stringify({
        target,
        action: 'rebuild',
        reason: 'build output modified since last build',
        fingerprint: input.fingerprint,
        outputSignature: output.outputSignature,
        fileCount: input.fileCount,
        durationMs,
      }),
    );
    return;
  }

  console.log(
    JSON.stringify({
      target,
      action: 'reuse',
      reason: 'inputs unchanged',
      fingerprint: input.fingerprint,
      outputSignature: output.outputSignature,
      fileCount: input.fileCount,
      durationMs,
    }),
  );
}

runCli();
