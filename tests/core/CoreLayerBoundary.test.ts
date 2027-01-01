import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(__dirname, '../..');
const CORE_ROOT = path.join(REPO_ROOT, 'src', 'core');
const FORBIDDEN_ROOTS = [
  { layer: 'main', dir: path.join(REPO_ROOT, 'src', 'main') },
  { layer: 'renderer', dir: path.join(REPO_ROOT, 'src', 'renderer') },
] as const;

const SOURCE_FILE_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']);

interface UpwardImportViolation {
  file: string;
  specifier: string;
  targetLayer: 'main' | 'renderer';
}

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (entry.isFile() && SOURCE_FILE_EXTENSIONS.has(path.extname(entry.name))) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function readStringLiteralText(node: ts.Node | undefined): string | null {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  return null;
}

function getScriptKind(fileName: string): ts.ScriptKind {
  const ext = path.extname(fileName);
  if (ext === '.tsx') return ts.ScriptKind.TSX;
  if (ext === '.jsx') return ts.ScriptKind.JSX;
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function extractModuleSpecifiers(source: string, fileName = 'sample.ts'): string[] {
  const sourceFile = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    false,
    getScriptKind(fileName),
  );
  const specifiers = new Set<string>();

  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const text = readStringLiteralText(node.moduleSpecifier);
      if (text) specifiers.add(text);
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      const text = readStringLiteralText(node.moduleReference.expression);
      if (text) specifiers.add(text);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      const text = readStringLiteralText(node.argument.literal);
      if (text) specifiers.add(text);
    } else if (ts.isCallExpression(node)) {
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === 'require';
      if (isDynamicImport || isRequire) {
        const text = readStringLiteralText(node.arguments[0]);
        if (text) specifiers.add(text);
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return Array.from(specifiers);
}

function isWithinDir(targetPath: string, parentDir: string): boolean {
  const normalizedTarget = path.resolve(targetPath);
  const normalizedParent = path.resolve(parentDir);
  return (
    normalizedTarget === normalizedParent ||
    normalizedTarget.startsWith(`${normalizedParent}${path.sep}`)
  );
}

function findForbiddenLayer(filePath: string, specifier: string): 'main' | 'renderer' | null {
  const normalized = specifier.replace(/\\/g, '/');
  if (normalized.startsWith('.')) {
    const resolved = path.resolve(path.dirname(filePath), normalized);
    for (const forbidden of FORBIDDEN_ROOTS) {
      if (isWithinDir(resolved, forbidden.dir)) {
        return forbidden.layer;
      }
    }
    return null;
  }

  for (const forbidden of FORBIDDEN_ROOTS) {
    if (
      normalized === `src/${forbidden.layer}` ||
      normalized.startsWith(`src/${forbidden.layer}/`)
    ) {
      return forbidden.layer;
    }
  }
  return null;
}

function scanCoreForUpwardImports(coreDir: string): UpwardImportViolation[] {
  const violations: UpwardImportViolation[] = [];
  for (const filePath of collectSourceFiles(coreDir)) {
    const content = fs.readFileSync(filePath, 'utf8');
    for (const specifier of extractModuleSpecifiers(content, filePath)) {
      const targetLayer = findForbiddenLayer(filePath, specifier);
      if (targetLayer) {
        violations.push({
          file: path.relative(REPO_ROOT, filePath).replace(/\\/g, '/'),
          specifier,
          targetLayer,
        });
      }
    }
  }
  return violations;
}

describe('core layer dependency boundary', () => {
  it('detects all upward module reference forms accurately via TS AST and ignores comments, strings, and regexes', () => {
    const sample = [
      "// import { x } from '../../main/ignored';",
      "/* export * from '../../renderer/ignored'; */",
      "export const notAnImport = \"from '../../main/string-literal'\";",
      "export const fakeDyn = \"import('../../main/string-dyn')\";",
      "export const fakeReq = \"require('../../renderer/string-req')\";",
      'export const regexWithQuoteAndComment = /[\'"]\\/*/g;',
      'export const num = 1;',
      "import '../../main/side-effect';",
      "import type { Foo } from '../../main/ipcContract';",
      "import{bar}from'../../renderer/workbench/tight';",
      "import/*comment*/'../../renderer/workbench/commented';",
      "export { baz } from '../../renderer/workbench/other';",
      "type Imported = import('../../main/type-import').Bar;",
      "const lazy = () => import('../../main/lazy');",
      "const cjs = require('../../renderer/cjs');",
      "import { ok } from '../vfs/WorkspaceVfs';",
    ].join('\n');

    const detected = extractModuleSpecifiers(sample)
      .map((spec) => ({
        spec,
        layer: findForbiddenLayer(path.join(CORE_ROOT, 'session', 'sample.ts'), spec),
      }))
      .filter((item) => item.layer !== null);

    expect(detected).toEqual([
      { spec: '../../main/side-effect', layer: 'main' },
      { spec: '../../main/ipcContract', layer: 'main' },
      { spec: '../../renderer/workbench/tight', layer: 'renderer' },
      { spec: '../../renderer/workbench/commented', layer: 'renderer' },
      { spec: '../../renderer/workbench/other', layer: 'renderer' },
      { spec: '../../main/type-import', layer: 'main' },
      { spec: '../../main/lazy', layer: 'main' },
      { spec: '../../renderer/cjs', layer: 'renderer' },
    ]);
  });

  it('forbids src/core from importing src/main or src/renderer', () => {
    const violations = scanCoreForUpwardImports(CORE_ROOT);
    expect(violations).toEqual([]);
  });
});
