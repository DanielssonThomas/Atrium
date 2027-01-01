import ts from 'typescript';
import { parse } from 'svelte/compiler';

// Both module and instance scripts can contribute dependencies. Keep the
// imported and exported names so a public index can expose multiple layers.
export function imports(file, source, review, native) {
  const edges = [];
  const imported = new Set();
  const svelte = file.endsWith('.svelte');
  const component = svelte && parse(source, { modern: true });
  const scripts = svelte
    ? [component.module, component.instance]
        .filter(Boolean)
        .map(({ content }) => source.slice(content.start, content.end))
    : [source];

  for (const script of scripts) {
    const tree = ts.createSourceFile(file, script, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const bindings = new Map();

    function visit(node) {
      if (ts.isImportDeclaration(node)) {
        const clause = node.importClause;
        const names = new Map();
        if (clause?.name) names.set(clause.name.text, 'default');
        const group = clause?.namedBindings;
        if (group && ts.isNamedImports(group)) {
          for (const item of group.elements) {
            names.set(item.name.text, (item.propertyName ?? item.name).text);
          }
        }
        const spec = node.moduleSpecifier.text;
        if (group && ts.isNamespaceImport(group)) names.set(group.name.text, '*');
        for (const [local, name] of names) bindings.set(local, { spec, name });
        for (const local of names.keys()) imported.add(local);
        const onlyTypes =
          !clause?.name &&
          group &&
          ts.isNamedImports(group) &&
          group.elements.length > 0 &&
          group.elements.every((item) => item.isTypeOnly);
        edges.push({ spec, names: [...names.values()], types: clause?.isTypeOnly || onlyTypes });
      } else if (ts.isExportDeclaration(node)) {
        const spec = node.moduleSpecifier?.text;
        const group = node.exportClause;
        if (!group || ts.isNamespaceExport(group)) {
          edges.push({ spec, exported: group?.name.text ?? '*', name: '*', types: node.isTypeOnly });
        } else {
          for (const item of group.elements) {
            const name = (item.propertyName ?? item.name).text;
            const target = spec ? { spec, name } : bindings.get(name);
            if (target)
              edges.push({ ...target, exported: item.name.text, types: node.isTypeOnly || item.isTypeOnly });
          }
        }
      } else if (ts.isExportAssignment(node) && ts.isIdentifier(node.expression)) {
        const target = bindings.get(node.expression.text);
        if (target) edges.push({ ...target, exported: 'default' });
      } else if (
        ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText(tree) === 'require')
      ) {
        const arg = node.arguments[0];
        if (arg && ts.isStringLiteralLike(arg)) edges.push({ spec: arg.text });
        else review('dynamic import');
      } else if (ts.isIdentifier(node) && /^__TAURI(?:_INTERNALS)?__$/.test(node.text)) {
        native(node.text);
      } else if (
        ts.isElementAccessExpression(node) &&
        /^__TAURI(?:_INTERNALS)?__$/.test(node.argumentExpression.text)
      ) {
        native(node.argumentExpression.text);
      }
      ts.forEachChild(node, visit);
    }
    // Local named exports may precede their imports.
    for (const statement of tree.statements) if (ts.isImportDeclaration(statement)) visit(statement);
    for (const statement of tree.statements) if (!ts.isImportDeclaration(statement)) visit(statement);
  }

  if (svelte) {
    function inspect(node) {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'ImportExpression') {
        if (typeof node.source.value === 'string') edges.push({ spec: node.source.value });
        else review('dynamic import');
      }
      if (node.type === 'SvelteComponent' || (node.type === 'Component' && !imported.has(node.name))) {
        review('dynamic component');
      }
      if (node.type === 'Identifier' && /^__TAURI(?:_INTERNALS)?__$/.test(node.name)) native(node.name);
      for (const child of Object.values(node)) inspect(child);
    }
    inspect(component.fragment);
  }
  return edges;
}
