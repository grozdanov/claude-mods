// Writes art.js, the browser copy of the mod's own drawing code, so the page
// shows the real palette, prices and card. Run it after changing hooks/art.ts
// or hooks/font.ts; it needs `tsc` on your PATH:  node usage/docs/build.mjs
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const NAMES = ['INTER_400', 'INTER_500', 'INTER_600', 'PALETTE', 'TTL_MS', 'MODELS', 'CTX_AT', 'ROBO_SIZE', 'costOf', 'readCost', 'writeCost', 'modelOf', 'est', 'usd', 'tok', 'fmtSpan', 'hitOf', 'chipSvg', 'roboSvg', 'cardSvg']

const out = mkdtempSync(join(tmpdir(), 'usage-docs-'))
try {
  const hooks = ['font.ts', 'art.ts'].map(f => fileURLToPath(new URL(`../hooks/${f}`, import.meta.url)))
  const run = spawnSync('tsc', [...hooks, '--target', 'es2022', '--module', 'esnext', '--moduleResolution', 'bundler', '--skipLibCheck', '--noCheck', '--ignoreConfig', '--rootDir', fileURLToPath(new URL('..', import.meta.url)), '--outDir', out], { encoding: 'utf8' })
  const files = ['font.js', 'art.js'].map(f => join(out, 'hooks', f))
  if (run.error || !files.every(existsSync)) throw new Error(run.error?.message ?? run.stdout)
  const source = files.map(f => readFileSync(f, 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '')).join('\n')
  writeFileSync(
    new URL('art.js', import.meta.url),
    `// Generated from hooks/art.ts and hooks/font.ts by build.mjs: do not edit by hand.\nconst Art = (() => {\n${source}\nreturn { ${NAMES.join(', ')} }\n})()\n`,
  )
} finally {
  rmSync(out, { recursive: true, force: true })
}
