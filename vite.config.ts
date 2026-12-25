import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import electron from 'vite-plugin-electron';
import renderer from 'vite-plugin-electron-renderer';
import fs from 'node:fs';
import path from 'node:path';

function preloadCjsPlugin(): Plugin {
  const copyPreload = () => {
    const src = path.resolve(__dirname, 'electron/preload.cjs');
    const destDir = path.resolve(__dirname, 'dist-electron');
    if (fs.existsSync(src)) {
      fs.mkdirSync(destDir, { recursive: true });
      fs.copyFileSync(src, path.join(destDir, 'preload.cjs'));
      fs.copyFileSync(src, path.join(destDir, 'preload.js'));
    }
    const iconIco = path.resolve(__dirname, 'build/icon.ico');
    const iconPng = path.resolve(__dirname, 'build/icon.png');
    if (fs.existsSync(iconIco)) {
      fs.mkdirSync(destDir, { recursive: true });
      fs.copyFileSync(iconIco, path.join(destDir, 'icon.ico'));
    }
    if (fs.existsSync(iconPng)) {
      fs.mkdirSync(destDir, { recursive: true });
      fs.copyFileSync(iconPng, path.join(destDir, 'icon.png'));
    }
  };

  return {
    name: 'preload-cjs-handler',
    buildStart() {
      copyPreload();
    },
    closeBundle() {
      copyPreload();
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [
    react(),
    electron([
      {
        // Main-Process entry file of the Electron App.
        entry: 'electron/main.ts',
      },
    ]),
    preloadCjsPlugin(),
    renderer(),
  ],
});
