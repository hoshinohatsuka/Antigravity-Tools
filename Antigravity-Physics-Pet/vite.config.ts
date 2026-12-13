import { configDefaults, defineConfig } from 'vitest/config';
import { packSkinTextures } from './scripts/skins/pack-textures.ts';

export default defineConfig({
  base: './',
  clearScreen: false,
  plugins: [packSkinTextures()],
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/electron/**', '**/native/**', '**/artifacts/**'] },
  },
  test: {
    exclude: [...configDefaults.exclude, '_gw-*/**', 'rebuild/**'],
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: { main: 'index.html', debug: 'debug.html', assistant: 'assistant.html' },
    },
  },
});
