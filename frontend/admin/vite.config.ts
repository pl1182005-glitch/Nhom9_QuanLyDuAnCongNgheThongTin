import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const gatewayTarget = process.env.VITE_GATEWAY_TARGET ?? 'http://localhost:5000';

export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  server: {
    port: 5174,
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
          if (id.includes('node_modules/antd') || id.includes('node_modules/@ant-design')) return 'vendor-antd';
          if (id.includes('node_modules/recharts')) return 'vendor-charts';
        },
      },
    },
  },
});
