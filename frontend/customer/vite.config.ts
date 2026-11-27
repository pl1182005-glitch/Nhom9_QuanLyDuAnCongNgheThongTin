import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const gatewayTarget = process.env.VITE_GATEWAY_TARGET ?? 'http://localhost:5000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: false,
    proxy: {
      '/api': { target: gatewayTarget, changeOrigin: true },
      '/gateway': { target: gatewayTarget, changeOrigin: true },
      '/health': { target: gatewayTarget, changeOrigin: true },
      '/storage': { target: gatewayTarget, changeOrigin: true },
      '/hubs': { target: gatewayTarget, changeOrigin: true, ws: true },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'vendor-three';
          if (id.includes('node_modules/@react-three')) return 'vendor-r3f';
          if (id.includes('node_modules/gsap') || id.includes('node_modules/motion')) return 'vendor-motion';
          if (id.includes('node_modules/@tanstack')) return 'vendor-query';
        },
      },
    },
  },
});
