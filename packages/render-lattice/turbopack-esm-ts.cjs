/**
 * Adapter for Next's Turbopack only: source uses NodeNext-compatible .js
 * specifiers so the npm library emits valid ESM. Turbopack currently requires
 * extensionless specifiers to resolve existing TS/TSX source modules.
 *
 * Parse actual module declarations rather than altering arbitrary strings,
 * JSX, or comments. Next pins its bundled Babel parser; no library runtime
 * dependency or mutation of source files is introduced.
 */
const { parse } = require('next/dist/compiled/babel/parser');
module.exports = function esmTypeScriptLoader(source) {
  const plugins = ['typescript'];
  if (this?.resourcePath?.endsWith('.tsx')) plugins.push('jsx');
  const ast = parse(source, { sourceType: 'module', plugins });
  const edits = [];
  function rewrite(node) {
    if (node?.type !== 'StringLiteral' || !/^\.\.?\/.*\.js$/.test(node.value)) return;
    // Remove only the literal .js suffix; relative and package URLs otherwise
    // remain exactly as authored.
    if (source.slice(node.end - 4, node.end - 1) === '.js') edits.push([node.end - 4, node.end - 1]);
  }
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (node.type === 'ImportDeclaration' || node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration' || node.type === 'ImportExpression') rewrite(node.source);
    if (node.type === 'CallExpression' && node.callee?.type === 'Import') rewrite(node.arguments[0]);
    for (const key of Object.keys(node)) if (key !== 'loc' && key !== 'comments') visit(node[key]);
  }
  visit(ast.program);
  for (const [start, end] of edits.sort((a,b)=>b[0]-a[0])) source=source.slice(0,start)+source.slice(end);
  return source;
};
