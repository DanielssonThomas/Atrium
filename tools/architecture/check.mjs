import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { dependencies } from './dependencies.mjs';

function* sources(root, folder = 'src') {
  for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
    const file = folder + '/' + entry.name;
    if (file === 'src/generated') continue;
    if (entry.isDirectory()) yield* sources(root, file);
    else if (/\.(ts|svelte|css)$/.test(file)) yield file;
  }
}

function reviewSize(file, count, record) {
  if (count < 200) return;
  const fields = ['owner', 'cohesion', 'decision', 'reviewer'];
  const exception = count > 300;
  if (exception) fields.push('author', 'rationale', 'revisit');
  const missing = fields.filter((key) => typeof record?.[key] !== 'string' || !record[key].trim());
  if (
    exception &&
    !missing.length &&
    record.author.trim().toLowerCase() === record.reviewer.trim().toLowerCase()
  ) {
    missing.push('independent reviewer');
  }
  if (missing.length) {
    const kind = exception ? 'independently reviewed exception' : 'architectural review';
    return `${file} (${count} lines): ${kind} required in tools/architecture/reviews.json (${missing.join(', ')})`;
  }
}

export async function check(root, records = {}) {
  const files = new Map();
  const report = { counts: new Map(), errors: [], reviews: [] };
  for (const file of sources(root)) {
    const filepath = join(root, file);
    const text = readFileSync(filepath, 'utf8');
    files.set(file, text);
    const formatted = await format(text, {
      ...(await resolveConfig(filepath)),
      filepath,
      plugins: ['prettier-plugin-svelte'],
      endOfLine: 'lf',
    });
    const count = formatted.split('\n').length - Number(formatted.endsWith('\n'));
    report.counts.set(file, count);
    const error = reviewSize(file, count, records[file]);
    if (error) report.errors.push(error);
  }
  dependencies(root, files, report);
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = 'tools/architecture/reviews.json';
  const records = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const { counts, reviews, errors } = await check(process.cwd(), records);
  for (const [file, count] of counts) if (count >= 200) console.log(file, count, 'formatted lines');
  for (const message of reviews) console.warn(message);
  for (const message of errors) console.error(message);
  console.log(
    `Checked ${counts.size} frontend files, ${errors.length} failures, ${reviews.length} review flags`,
  );
  if (errors.length) process.exitCode = 1;
}
