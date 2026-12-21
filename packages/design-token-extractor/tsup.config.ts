import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'tsup';

const pkg = JSON.parse(readFileSync('./package.json', 'utf8')) as { version: string };
const playwrightVersion = (
  JSON.parse(readFileSync('./node_modules/playwright/package.json', 'utf8')) as { version: string }
).version;

const SKILL_SCRIPTS_DIR = '../../plugin/skills/extract-tokens/scripts';

export default defineConfig({
  entry: { 'design-token-extractor': 'src/cli.ts' },
  format: ['esm'],
  target: 'node18',
  outDir: SKILL_SCRIPTS_DIR,
  clean: false,
  dts: false,
  minify: true,
  noExternal: ['commander', 'ora', 'postcss', 'zod'],
  banner: {
    js: "#!/usr/bin/env node\nimport { createRequire } from 'node:module';\nconst require = createRequire(import.meta.url);",
  },
  define: {
    __DTE_VERSION__: JSON.stringify(pkg.version),
  },
  onSuccess: async () => {
    const runtimePackage = {
      private: true,
      type: 'module',
      dependencies: { playwright: playwrightVersion },
    };
    writeFileSync(`${SKILL_SCRIPTS_DIR}/package.json`, `${JSON.stringify(runtimePackage, null, 2)}\n`);
  },
});
