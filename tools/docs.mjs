import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path/posix'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
const index = 'docs/INDEX.md'
const pages = new Map([['README.md', read('README.md')]])
const out = ['# Planning index', '', 'Start with [owner decisions](plan.md#owner-decisions). Ranges are inclusive. Run `node tools/docs.mjs` to refresh.']

for (const name of readdirSync('docs').sort()) {
  const file = 'docs/' + name
  if (file === index || !name.endsWith('.md')) continue
  const body = read(file)
  pages.set(file, body)
  const lines = body.trimEnd().split('\n')
  const starts = lines.flatMap((line, i) => line.startsWith('## ') ? [i] : [])
  if (!lines[0].startsWith('# ') || !starts.length) throw Error('Missing headings in ' + file)
  out.push('', '#' + lines[0], '', '| Section | Lines | Purpose |', '|---|---:|---|')
  const seen = new Set()
  for (const [i, start] of starts.entries()) {
    const title = lines[start].slice(3)
    const slug = title.toLowerCase().replaceAll(' ', '-')
    const summary = /^\*([^|]+)\*$/.exec(lines[start + 1])?.[1]
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || seen.has(slug) || !summary)
      throw Error('Invalid heading or summary in ' + file + ' at ' + (start + 1))
    seen.add(slug)
    let end = starts[i + 1] ?? lines.length
    while (!lines[end - 1].trim()) end--
    out.push(`| [${title}](${name}#${slug}) | ${start + 1}–${end} | ${summary} |`)
  }
}

const generated = out.join('\n') + '\n'
pages.set(index, generated)
for (const [file, body] of pages) {
  for (const [, href] of body.matchAll(/\]\(([^)]+)\)/g)) {
    if (/^https?:\/\//.test(href)) continue
    const [path, anchor] = href.split('#')
    const target = path ? normalize(join(dirname(file), path)) : file
    const headings = pages.get(target)?.split('\n').filter(l => l.startsWith('## '))
    if (!headings || (anchor && !headings.some(l => l.slice(3).toLowerCase().replaceAll(' ', '-') === anchor)))
      throw Error(`Broken local reference in ${file}: ${href}`)
  }
}
if (process.argv.includes('--check')) {
  if (read(index) !== generated) throw Error('Stale index. Run node tools/docs.mjs')
} else {
  writeFileSync(index, generated)
}
console.log('Checked ' + pages.size + ' Markdown files')
