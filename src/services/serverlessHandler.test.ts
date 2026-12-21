import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const API_DIR = path.join(ROOT_DIR, 'api');
const RELATIVE_IMPORT_RE = /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
const RUNTIME_EXT_RE = /\.(?:js|mjs|cjs|json)$/;

describe('Vercel serverless API ESM resolution', () => {
  test('api/*.ts handlers use explicit runtime extensions for relative imports', () => {
    const entries = fs.readdirSync(API_DIR).filter((name) => name.endsWith('.ts'));
    assert.ok(entries.length > 0, 'Expected at least one handler in api/');

    for (const entry of entries) {
      const source = fs.readFileSync(path.join(API_DIR, entry), 'utf8');
      // Strip `import type` statements (erased at runtime)
      const runtimeSource = source.replace(/^\s*import\s+type\b[^;\n]*;?\s*$/gm, '');
      const matches = [...runtimeSource.matchAll(RELATIVE_IMPORT_RE)];
      for (const match of matches) {
        const specifier = match[1];
        assert.match(
          specifier,
          RUNTIME_EXT_RE,
          `api/${entry} has extensionless/non-runtime relative import "${specifier}" which breaks Node ESM on Vercel`
        );
      }
    }
  });

  test('api/[...path].ts imports ../server.js and vercel.json traces server.js and firebase-applet-config.json', () => {
    const handlerSource = fs.readFileSync(path.join(API_DIR, '[...path].ts'), 'utf8');
    assert.match(handlerSource, /from\s+['"]\.\.\/server\.js['"]/);
    assert.equal(
      /from\s+['"]\.\.\/server['"]/.test(handlerSource),
      false,
      'api/[...path].ts must not import extensionless ../server'
    );

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')) as {
      type?: string;
      scripts?: { build?: string };
    };
    assert.equal(pkg.type, 'module');
    assert.match(pkg.scripts?.build || '', /--format=esm/);
    assert.match(pkg.scripts?.build || '', /--outfile=server\.js/);

    const vercelConfig = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'vercel.json'), 'utf8')) as {
      functions?: Record<string, { includeFiles?: string | string[] }>;
      rewrites?: Array<{ source?: string; destination?: string }>;
    };
    const fnConfig = vercelConfig.functions?.['api/**/*.ts'];
    assert.ok(fnConfig, 'vercel.json must configure functions["api/**/*.ts"]');
    const includeValue = Array.isArray(fnConfig.includeFiles)
      ? fnConfig.includeFiles.join(',')
      : String(fnConfig.includeFiles || '');
    assert.match(includeValue, /server\.js/);
    assert.match(includeValue, /firebase-applet-config\.json/);

    const spaRewrite = vercelConfig.rewrites?.find((r) => r.destination === '/index.html');
    assert.ok(spaRewrite?.source?.includes('api/'), 'SPA rewrite must continue excluding /api/');
  });

  test('built server.js (when present) has no extensionless relative imports', () => {
    const serverJsPath = path.join(ROOT_DIR, 'server.js');
    if (!fs.existsSync(serverJsPath)) return;

    const source = fs.readFileSync(serverJsPath, 'utf8');
    const matches = [...source.matchAll(RELATIVE_IMPORT_RE)];
    for (const match of matches) {
      const specifier = match[1];
      assert.match(
        specifier,
        RUNTIME_EXT_RE,
        `server.js contains extensionless relative import "${specifier}"`
      );
    }
  });
});
