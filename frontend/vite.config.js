import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { copyFile } from 'fs/promises';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'copy-extension-files',
      writeBundle: async () => {
        try {
          // Copy manifest to dist
          await copyFile('public/manifest.json', 'dist/manifest.json');
          
          // Copy icons
          await copyFile('public/icons/icon16.png', 'dist/icons/icon16.png').catch(() => {});
          await copyFile('public/icons/icon48.png', 'dist/icons/icon48.png').catch(() => {});
          await copyFile('public/icons/icon128.png', 'dist/icons/icon128.png').catch(() => {});
          
          console.log('Extension files copied to dist/');
        } catch (error) {
          console.error('Error copying extension files:', error);
        }
      }
    }
  ],
  build: {
    rollupOptions: {
      input: {
        // Main popup
        main: resolve(__dirname, 'index.html'),
        
        // Content script
        'content-scripts/autofill': resolve(__dirname, 'src/content-scripts/autofill.js'),
        
        // Background script
        'background/service-worker': resolve(__dirname, 'src/background/service-worker.js'),
      },
      output: {
        entryFileNames: (chunkInfo) => {
          // Keep the directory structure for content and background scripts
          if (chunkInfo.name.includes('/')) {
            return `${chunkInfo.name}.js`;
          }
          return `assets/[name]-[hash].js`;
        },
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]'
      }
    },
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    minify: false, // Disable for easier debugging
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  define: {
    'process.env': process.env
  }
});