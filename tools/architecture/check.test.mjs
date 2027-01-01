import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { check } from './check.mjs';

async function fixture(t, files, reviews = {}) {
  const root = mkdtempSync(join(tmpdir(), 'atrium-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [file, text] of Object.entries(files)) {
    const path = join(root, 'src', file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  writeFileSync(
    join(root, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: { paths: { '@/*': ['./src/*'] } },
    }),
  );
  return check(root, reviews);
}

const atom = 'libs/ui/button/ButtonAtom.svelte';
const molecule = 'libs/chat/SendMolecule.svelte';
const organism = 'libs/chat/ChatOrganism.svelte';
const button = "export { default as ButtonAtom } from './ButtonAtom.svelte'";
const compose = (source) => `<script lang="ts">${source}</script>`;
const lines = (n) => '// line\n'.repeat(n);

test('accept a selected atom from a mixed entry and reject a misleading public suffix', async (t) => {
  const index = 'libs/ui/button/index.ts';
  const files = {
    [molecule]: compose("import { ButtonAtom } from '@/libs/ui/button'"),
    [atom]: '',
    'libs/ui/button/MenuOrganism.svelte': '',
    [index]: button + "; export { default as MenuOrganism } from './MenuOrganism.svelte'",
  };
  assert.deepEqual((await fixture(t, files)).errors, []);
  const renamed = await fixture(t, {
    ...files,
    [index]: button + "; export { default as MenuAtom } from './MenuOrganism.svelte'",
  });
  assert.match(renamed.errors.join('\n'), /index.ts.*MenuOrganism.*MenuAtom/);
});

test('flag an injected component and catch a static dynamic import', async (t) => {
  const result = await fixture(t, {
    [atom]: compose('let { View } = $props();') + '<View/>',
    [molecule]: compose("import('./ChatOrganism.svelte')"),
    [organism]: '',
  });
  assert.match(result.reviews.join('\n'), /ButtonAtom.*dynamic/);
  assert.match(result.errors.join('\n'), /SendMolecule.*ChatOrganism.*lower/);
});

test('accept type-only desktop contracts but reject an imported native client', async (t) => {
  const result = await fixture(t, {
    'libs/native/index.ts': 'export interface Desktop {} export const desktop = {};',
    [atom]: compose("import { type Desktop } from '@/libs/native'"),
    [molecule]: compose("import { desktop } from '@/libs/native'"),
  });
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /SendMolecule.*native/);
});
const review = {
  owner: 'Chat',
  cohesion: 'Keyboard and focus change together',
  decision: 'Keep both handlers with the interaction',
  reviewer: 'Sam',
};

test('count formatted source, including blank lines, comments and handwritten tests', async (t) => {
  const result = await fixture(t, {
    'a.ts': lines(150),
    'b.test.ts': lines(151),
    'c.css': '/* x */\n'.repeat(199),
    'd.ts': lines(198) + '\nconst d=1;',
    'e.ts': lines(298) + 'let x=1;let y=2;',
    'f.ts': lines(301),
    'generated/contracts.ts': lines(400),
  });
  assert.deepEqual(Object.fromEntries(result.counts), {
    'src/a.ts': 150,
    'src/b.test.ts': 151,
    'src/c.css': 199,
    'src/d.ts': 200,
    'src/e.ts': 300,
    'src/f.ts': 301,
  });
  assert.equal(result.errors.length, 3);
  assert.match(result.errors.join('\n'), /d.ts.*200.*review/);
  assert.match(result.errors.join('\n'), /e.ts.*300.*review/);
  assert.match(result.errors.join('\n'), /f.ts.*301.*exception/);
});

test('one review covers the combined script, markup and style', async (t) => {
  const file = compose(lines(100) + 'let x=1;') + '<p>{x}</p><style>' + '/* x */\n'.repeat(100) + '</style>';
  const result = await fixture(t, { [atom]: file }, { ['src/' + atom]: review });
  assert.ok(result.counts.get('src/' + atom) > 200);
  assert.deepEqual(result.errors, []);
});

test("an exception requires independent review and only covers one file's size", async (t) => {
  const exception = {
    ...review,
    rationale: 'One state machine',
    revisit: 'When focus moves out',
    author: 'Lee',
  };
  const path = 'src/' + atom;
  const source = compose(lines(301) + "import { invoke } from '@tauri-apps/api/core';");
  const sibling = 'libs/ui/button/LinkAtom.svelte';
  const result = await fixture(t, { [atom]: source, [sibling]: compose(lines(301)) }, { [path]: exception });
  assert.equal(result.errors.length, 2);
  assert.match(result.errors.join('\n'), /ButtonAtom.*@tauri-apps/);
  assert.match(result.errors.join('\n'), /LinkAtom.*exception/);
  for (const invalid of [{ author: 'Sam' }, { revisit: '' }, { rationale: null }]) {
    const rejected = await fixture(
      t,
      { [atom]: compose(lines(301)) },
      { [path]: { ...exception, ...invalid } },
    );
    assert.match(rejected.errors[0], /exception/);
  }
});

test('downward composition through an alias and a selective public entry', async (t) => {
  const result = await fixture(t, {
    [organism]: compose("import Send from './SendMolecule.svelte'"),
    [molecule]: compose("import { ButtonAtom } from '@/libs/ui/button'"),
    [atom]: '<button>Go</button>',
    'libs/ui/button/index.ts': button,
    'libs/ui/button/DialogOrganism.svelte': '',
  });
  assert.deepEqual(result.errors, []);
});

test('track selected exports through barrels without charging unrelated siblings', async (t) => {
  const result = await fixture(t, {
    [organism]: compose("import { Other as Child } from '@/libs/tools'"),
    'libs/tools/index.ts': "export * from './views'",
    'libs/tools/views.ts': "export { default as Other } from './OtherOrganism.svelte'",
    'libs/tools/OtherOrganism.svelte': '',
  });
  assert.match(result.errors.join('\n'), /ChatOrganism.*index.ts.*views.ts.*OtherOrganism.*lower/);
});

test('private re-export, upward import and cycle show paths', async (t) => {
  const result = await fixture(t, {
    [organism]: compose("import X from './SendMolecule.svelte'"),
    [molecule]: compose("import X from './ChatOrganism.svelte'"),
    'libs/tools/index.ts': "export { default as Send } from '@/libs/chat/SendMolecule.svelte'",
  });
  const errors = result.errors.join('\n');
  assert.match(errors, /tools.*SendMolecule.*index.ts/);
  assert.match(errors, /SendMolecule.*ChatOrganism.*lower/);
  assert.match(errors, /cycle.*ChatOrganism.*SendMolecule.*ChatOrganism/);
});

test('review dynamic composition and reject direct IPC and missing suffixes', async (t) => {
  const result = await fixture(t, {
    [atom]: compose("import(name); window.__TAURI__.core.invoke('test')"),
    [molecule]: compose("const api = import('@tauri-apps/api/core')"),
    'libs/chat/Odd.svelte': '',
  });
  assert.match(result.reviews.join('\n'), /ButtonAtom.*dynamic/);
  assert.match(result.errors.join('\n'), /ButtonAtom.*__TAURI__/);
  assert.match(result.errors.join('\n'), /SendMolecule.*@tauri-apps/);
  assert.match(result.errors.join('\n'), /Odd.svelte.*Atom/);
});
