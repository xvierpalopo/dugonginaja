import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

export const ROOT = path.resolve(import.meta.dirname, '..');

export function sourceFiles(dir, pattern = /\.tsx?$/) {
  return fs
    .readdirSync(path.join(ROOT, dir), { recursive: true })
    .filter((name) => pattern.test(name))
    .map((name) => path.join(dir, name));
}

export const readSource = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

const HIDDEN_ATTRIBUTES = /^(className|class|key|id|href|src|d|fill|stroke|style|lang|rel|target|type|data-.*|layoutId|transform)$/;

/** Text a person could read: JSX text and sentence-like strings. Logs, imports and class names are skipped. */
export function visibleStrings(file) {
  const source = ts.createSourceFile(file, readSource(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found = [];
  const add = (node, text) => {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (clean) found.push({ text: clean, line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1 });
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isTypeNode(node)) return;
    if (ts.isCallExpression(node) && /^console\./.test(node.expression.getText())) return;
    if (ts.isJsxAttribute(node) && HIDDEN_ATTRIBUTES.test(node.name.getText())) return;
    if (ts.isJsxText(node)) add(node, node.text);
    else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node)) {
      const text = ts.isTemplateExpression(node)
        ? [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(' … ')
        : node.text;
      // One word, a URL or a class list is code; a capital or a sentence is copy.
      if (/^[A-Z“]/.test(text) || /[a-z] [a-z]+ [a-z]/i.test(text)) add(node, text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

export const LOCALES = ['id', 'en', 'ja', 'ko'];
/** The texts of the learning app in one of its languages. */
export const messagesOf = (locale) => JSON.parse(readSource(`apps/english-app/src/messages/${locale}.json`));
