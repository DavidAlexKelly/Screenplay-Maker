import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** The path the app is served under, here and on davidzarragakelly.com. Keep vercel.json in step. */
const BASE = '/screenplaymaker/';

// `vite build` makes the website. `vite build --mode artifact` makes the copy that runs inside Claude,
// where files sit beside the page, so every link has to be relative.
export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    base: artifact ? './' : BASE,
    plugins: [react()],
    build: {
      target: 'es2022',
      outDir: artifact ? 'dist-artifact' : `dist${BASE}`,
      emptyOutDir: true,
      chunkSizeWarningLimit: 2500,
      ...(artifact && {
        modulePreload: false,
        rollupOptions: {
          output: {
            entryFileNames: 'assets/[name].js',
            chunkFileNames: 'assets/[name].js',
            assetFileNames: 'assets/[name][extname]',
          },
        },
      }),
    },
    test: { environment: 'node', include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'] },
  };
});
