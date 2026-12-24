// Catches a component used in JSX but never imported or defined (the build does not, it only fails when the screen opens).
import { readdirSync, readFileSync, statSync } from 'fs'
import path from 'path'
const walk = (d) => readdirSync(d).flatMap((n) => { const p = path.join(d, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.jsx') ? [p] : [] })
let bad = 0
for (const f of walk('src')) {
  const s = readFileSync(f, 'utf8')
  for (const t of new Set([...s.matchAll(/<([A-Z][A-Za-z0-9]*)[\s/>.]/g)].map((m) => m[1]))) {
    const def = new RegExp(`(import[^;\\n]*\\b${t}\\b|function ${t}\\b|const ${t}\\b|class ${t}\\b|let ${t}\\b|: ${t}\\b)`)
    if (!def.test(s)) { console.log(`${f}: <${t}> is used but not imported or defined`); bad++ }
  }
}
if (bad) process.exit(1)
console.log('Every component used in JSX is imported or defined')
