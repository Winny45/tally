// Bundles src/lib/summary.ts (and the app's own calculations it uses) into the `jarvis-summary` edge function.
// `--check` only reports whether the committed copy is up to date.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const at = p => fileURLToPath(new URL(`../${p}`, import.meta.url))
const OUT = at('supabase/functions/jarvis-summary/summary.js')

export async function bundle(entry) {
  const res = await build({
    configFile: false, envFile: false, logLevel: 'error', publicDir: false,
    build: {
      write: false, minify: false, target: 'es2023',
      lib: { entry, formats: ['es'] },
      rolldownOptions: { treeshake: { moduleSideEffects: false } }, // leaves out the CSV reader, which isn't used here
    },
  })
  return [res].flat()[0].output[0].code
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const code = `// Generated from src/lib/summary.ts by \`npm run build:summary\`. Do not edit.\n${await bundle(at('src/lib/summary.ts'))}`
  const same = (() => { try { return readFileSync(OUT, 'utf8').replaceAll('\r\n', '\n') === code } catch { return false } })()
  if (!process.argv.includes('--check')) { if (!same) writeFileSync(OUT, code); console.log(same ? 'summary.js already up to date' : 'summary.js written') }
  else if (!same) { console.error('summary.js is out of date: run `npm run build:summary`'); process.exit(1) }
}
