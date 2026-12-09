import 'reflect-metadata';
import express from 'express';
import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { bootstrapMicroservice } from '../../common/http';
import { createCatalogModule, defaultCatalogConfig } from './catalog.module';

const STORAGE_CONTENT_TYPES: Record<string, string> = {
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.usdz': 'model/vnd.usdz+zip',
  '.usdc': 'application/octet-stream',
  '.hdr': 'application/octet-stream',
  '.ktx2': 'image/ktx2',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

async function main() {
  const config = defaultCatalogConfig();
  const AppModule = createCatalogModule(config);
  const storageDir = join(config.workspaceRoot, 'storage');

  await bootstrapMicroservice(AppModule, config, (app) => {
    if (existsSync(storageDir)) {
      app.use(
        '/storage',
        express.static(storageDir, {
          setHeaders: (res, filePath) => {
            const ext = extname(filePath).toLowerCase();
            if (STORAGE_CONTENT_TYPES[ext]) {
              res.setHeader('Content-Type', STORAGE_CONTENT_TYPES[ext]);
            }
          },
        }),
      );
    }
  });
}

main().catch((err) => {
  console.error('[AUTO360.Catalog.API] Fatal startup error:', err);
  process.exit(1);
});
