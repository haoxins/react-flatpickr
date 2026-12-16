import {fileURLToPath} from 'node:url';
import react from '@vitejs/plugin-react';
import dts from 'vite-plugin-dts';
import {defineConfig} from 'vite';
import packageJSON from './package.json';

export default defineConfig({
  plugins: [dts({rollupTypes: true, include: ['lib'], entryRoot: 'lib'}), react()],
  build: {
    sourcemap: true,
    lib: {
      entry: fileURLToPath(new URL('lib/index.ts', import.meta.url)),
      fileName: packageJSON.name,
      formats: ['cjs', 'es']
    },
    outDir: 'build',
    rollupOptions: {
      external: [...Object.keys(packageJSON.dependencies), ...Object.keys(packageJSON.peerDependencies)]
    }
  }
});
