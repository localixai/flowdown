import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: { index: 'src/index.ts', terminal: 'src/terminal.ts' },
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  dts: true,
  // The build is the source with its types taken off, comments and names as written: it needs no map.
  sourcemap: false,
  clean: true,
  exports: false,
  publint: false,
})
