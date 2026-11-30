import { readdirSync, readFileSync } from 'node:fs';
import { extname, relative, resolve } from 'node:path';
import * as ts from 'typescript';
import type { Page } from '@playwright/test';

// High-confidence implementation vocabulary only. Do not treat legitimate
// subscription plans, pending payments, public preview notices or customer
// records as defects. The browser scan is only for the disposable QA matrix.
const internalRules: ReadonlyArray<{ name: string; expression: RegExp }> = [
  { name: 'plan interno', expression: /\b(?:plan(?:es)?\s+(?:de\s+)?implementaci[oó]n|plan\s+maestro|roadmap|microtareas?|vertical\s+slice|slice\s+comercial)\b/iu },
  { name: 'fase de desarrollo', expression: /\bfases?\s+(?:(?:de\s+)?(?:implementaci[oó]n|desarrollo)|\d+(?:\.\d+)*)\b/iu },
  { name: 'funcionalidad pendiente de implementación', expression: /\b(?:pendiente\s+de\s+implementar|por\s+implementar|m[oó]dulo\s+en\s+desarrollo|funcionalidad\s+en\s+desarrollo)\b/iu },
  { name: 'identificador interno de tarea', expression: /\bN\d{1,2}\.\d{1,2}(?:\.[A-Z0-9]+)*\b/u }
];

export function detectInternalUiCopy(value: string): string[] {
  const text = value.replace(/\s+/g, ' ');
  return internalRules.filter(rule => rule.expression.test(text)).map(rule => rule.name);
}

export function inspectUiCopySource(sourceDirectory: string): { files: number; findings: string[] } {
  const findings: string[] = [];
  let files = 0;
  const inspect = (file: string): void => {
    const extension = extname(file);
    if (!['.html', '.ts'].includes(extension) || /\.(?:spec|test|d)\.ts$/.test(file)) return;
    files++;
    const content = readFileSync(file, 'utf8');
    const path = relative(sourceDirectory, file).replace(/\\/g, '/');
    const add = (value: string, line: number): void => {
      // Exact persisted historical value is intentionally recognized and
      // translated by presentarMotivoCosteo; the browser has no exception.
      if (path === 'app/features/inventario/costeo-presentacion.ts' &&
          value === 'Cutover ERP-N1.10 — Promedio Ponderado compatible') return;
      const withoutComments = value.replace(/<!--[\s\S]*?-->/g, '');
      for (const rule of detectInternalUiCopy(withoutComments)) {
        findings.push(path + ':' + line + ' — ' + rule);
      }
    };
    if (extension === '.html') {
      add(content, 1);
      return;
    }
    const source = ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node): void => {
      if (ts.isStringLiteralLike(node) ||
          node.kind === ts.SyntaxKind.TemplateHead ||
          node.kind === ts.SyntaxKind.TemplateMiddle ||
          node.kind === ts.SyntaxKind.TemplateTail) {
        const literal = node as ts.StringLiteralLike;
        add(literal.text, source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  };
  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = resolve(directory, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.isFile()) inspect(file);
    }
  };
  walk(sourceDirectory);
  return { files, findings };
}

export async function inspectRenderedUiCopy(page: Page): Promise<string[]> {
  const text = await page.locator('body').innerText();
  const attributes = await page.evaluate(() => {
    const values: string[] = [];
    for (const element of document.querySelectorAll('[aria-label], [title], [placeholder], [alt]')) {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (!rect.width || !rect.height || style.display === 'none' || style.visibility === 'hidden') continue;
      for (const attr of ['aria-label', 'title', 'placeholder', 'alt']) {
        const value = element.getAttribute(attr);
        if (value) values.push(value);
      }
    }
    return values;
  });
  return [...new Set([text, ...attributes].flatMap(detectInternalUiCopy))];
}
