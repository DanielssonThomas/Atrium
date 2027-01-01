import { relative, resolve, sep } from 'node:path';
import ts from 'typescript';
import { imports } from './imports.mjs';

const layers = ['Atom', 'Molecule', 'Organism', 'Template', 'Page'];

function layer(file) {
  return layers.findIndex((suffix) => file.endsWith(suffix + '.svelte'));
}

function domain(file) {
  return file.match(/^src\/libs\/(ui\/[^/]+|[^/]+)\//)?.[1];
}

function resolver(root, files) {
  const config = ts.readConfigFile(resolve(root, 'tsconfig.json'), ts.sys.readFile);
  if (config.error) throw Error(config.error.messageText);
  const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  options.moduleResolution ??= ts.ModuleResolutionKind.Bundler;
  const local = (path) => relative(root, path).split(sep).join('/');
  // TypeScript looks for a declaration when asked for a non-TS extension.
  const source = (path) => local(path).replace(/\.d\.(svelte|css)\.ts$/, '.$1');
  const host = { ...ts.sys, fileExists: (path) => files.has(source(path)) };
  return (file, spec) => {
    const result = ts.resolveModuleName(spec, resolve(root, file), options, host);
    return result.resolvedModule && source(result.resolvedModule.resolvedFileName);
  };
}

function checkCycles(graph, errors) {
  const active = new Set();
  const visited = new Set();
  function visit(file) {
    if (active.has(file)) {
      const chain = [...active];
      errors.add('cycle: ' + [...chain.slice(chain.indexOf(file)), file].join(' -> '));
      return;
    }
    if (visited.has(file)) return;
    visited.add(file);
    active.add(file);
    for (const { target } of graph.get(file)) visit(target);
    active.delete(file);
  }
  for (const file of graph.keys()) visit(file);
}

function checkComposition(graph, errors) {
  for (const file of graph.keys()) {
    if (!file.endsWith('.svelte')) continue;
    const visited = new Set();
    function follow(edge, path, selected) {
      if (edge.types) return;
      const { target, exported, name } = edge;
      if (exported && exported !== '*' && selected && !selected.includes(exported)) return;
      const names = name === '*' ? (exported === '*' ? selected : undefined) : name ? [name] : edge.names;
      const key = JSON.stringify([target, names]);
      if (visited.has(key)) return;
      visited.add(key);
      const chain = [...path, target];
      if (domain(target) === 'native' || target.startsWith('src/native/')) {
        errors.add(chain.join(' -> ') + ': use the injected desktop interface for Tauri access');
        return;
      }
      if (target.endsWith('.svelte')) {
        if (layer(target) >= layer(file)) errors.add(chain.join(' -> ') + ': compose a lower UI layer');
        return;
      }
      const dependencies = graph.get(target);
      const barrel = dependencies.some((item) => item.exported);
      for (const dependency of dependencies) {
        // Follow named public exports precisely. A helper without re-exports
        // can also supply components through a factory or a registry.
        if (dependency.exported || !barrel) {
          follow(dependency, chain, names);
        }
      }
    }
    for (const edge of graph.get(file)) follow(edge, [file]);
  }
}

export function dependencies(root, files, report) {
  const graph = new Map();
  const lookup = resolver(root, files);
  const errors = new Set();
  for (const [file, text] of files) {
    if (file.endsWith('.css')) continue;
    const edges = [];
    graph.set(file, edges);
    const native = (spec) => {
      if (!file.startsWith('src/libs/native/') && !file.startsWith('src/native/')) {
        errors.add(`${file} -> ${spec}: use the injected desktop interface for Tauri access`);
      }
    };
    const review = (reason) => report.reviews.push(`${file}: review unresolved ${reason}`);
    const owner = domain(file);
    if (file.endsWith('.svelte') && (layer(file) < 0 || (owner && layer(file) === 4))) {
      errors.add(`${file}: expected Atom, Molecule, Organism, Template or application Page suffix`);
    }
    for (const edge of imports(file, text, review, native)) {
      const spec = edge.spec;
      if (spec.startsWith('@tauri-apps/')) native(spec);
      const target = lookup(file, spec);
      if (!target) {
        if (spec.startsWith('.') || spec.startsWith('/') || spec.endsWith('.svelte')) {
          errors.add(`${file} -> ${spec}: expected a resolvable local dependency`);
        }
        continue;
      }
      const boundary = domain(target);
      if (
        edge.exported &&
        target.endsWith('.svelte') &&
        layer(target) >= 0 &&
        !edge.exported.endsWith(layers[layer(target)])
      ) {
        errors.add(`${file} -> ${target}: export ${edge.exported} with the ${layers[layer(target)]} suffix`);
      }
      if (
        boundary &&
        owner !== boundary &&
        target !== `src/libs/${boundary}/index.ts` &&
        !(file === 'src/main.ts' && target === 'src/libs/ui/theme/tokens.css')
      ) {
        errors.add(`${file} -> ${target}: use src/libs/${boundary}/index.ts`);
      }
      if (owner && owner === boundary && target === `src/libs/${owner}/index.ts`) {
        errors.add(`${file} -> ${target}: import locally inside ${owner}`);
      }
      if (!target.endsWith('.css')) edges.push({ ...edge, target });
    }
  }
  checkCycles(graph, errors);
  checkComposition(graph, errors);
  report.errors.push(...errors);
}
