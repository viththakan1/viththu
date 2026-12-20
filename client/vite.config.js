import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
const inlineCssPlugin = () => ({
  name: 'inline-css-plugin',
  enforce: 'post',
  apply: 'build',
  generateBundle(_, bundle) {
    let cssCode = '';
    for (const [fileName, chunk] of Object.entries(bundle)) {
      if (fileName.endsWith('.css') && chunk.type === 'asset') {
        cssCode += chunk.source;
        delete bundle[fileName];
      }
    }
    if (cssCode && bundle['index.html'] && bundle['index.html'].type === 'asset') {
      let html = String(bundle['index.html'].source);
      html = html.replace(/<link\s+[^>]*rel=["']stylesheet["'][^>]*>/gi, '');
      html = html.replace('</head>', `<style>${cssCode}</style></head>`);
      bundle['index.html'].source = html;
    }
  }
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const backendTarget = env.VITE_BACKEND_URL || 'http://localhost:5000'

  return {
    plugins: [react(), inlineCssPlugin()],
    build: {
      assetsInlineLimit: 0,
      target: 'es2020',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (
              id.includes('react-dom') ||
              id.includes('react-router-dom') ||
              id.includes('/react/') ||
              id.includes('\\react\\')
            ) {
              return 'react-vendor';
            }
            if (id.includes('lucide-react')) {
              return 'ui-icons';
            }
            if (id.includes('@react-oauth/google')) {
              return 'auth-vendor';
            }
          }
        }
      }
    },
    server: {
      port: 5173,
      host: true,
      proxy: {
        '/api': {
          target: backendTarget,
          changeOrigin: true,
          secure: false
        }
      }
    }
  }
})
