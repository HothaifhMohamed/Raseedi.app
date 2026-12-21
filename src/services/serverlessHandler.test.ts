import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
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

  test('jwks-rsa resolves a CommonJS-compatible jose version and loads without require(esm)', async () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')) as {
      overrides?: { 'jwks-rsa'?: { jose?: string } };
    };
    assert.equal(pkg.overrides?.['jwks-rsa']?.jose, '5.10.0');

    const req = createRequire(import.meta.url);
    const jwksPkgPath = req.resolve('jwks-rsa/package.json');
    const jwksRequire = createRequire(jwksPkgPath);
    const josePkg = jwksRequire('jose/package.json') as {
      version: string;
      exports?: { '.'?: { require?: string } };
    };
    assert.equal(josePkg.version, '5.10.0');
    assert.ok(
      typeof josePkg.exports?.['.']?.require === 'string' && josePkg.exports['.'].require.length > 0,
      'jose resolved by jwks-rsa must expose a CommonJS "require" export to avoid ERR_REQUIRE_ESM on Vercel'
    );

    // Explicitly verify jwks-rsa and firebase-admin load even when require(esm) is disabled
    execFileSync(
      process.execPath,
      [
        '--no-experimental-require-module',
        '-e',
        "require('jwks-rsa'); require('firebase-admin/app'); require('firebase-admin/auth'); require('firebase-admin/firestore');",
      ],
      { cwd: ROOT_DIR, stdio: 'pipe' }
    );

    // Verify jwks-rsa's retrieveSigningKeys (calls jose.importJWK + jose.exportSPKI) works on RSA & EC JWKs
    const { retrieveSigningKeys } = jwksRequire('./src/utils.js') as {
      retrieveSigningKeys: (jwks: Array<Record<string, unknown>>) => Promise<Array<{ kid: string; getPublicKey: () => string }>>;
    };
    const rsaPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const rsaJwk = { ...rsaPair.publicKey.export({ format: 'jwk' }), kid: 'rsa-test', use: 'sig', alg: 'RS256' };
    const ecPair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const ecJwk = { ...ecPair.publicKey.export({ format: 'jwk' }), kid: 'ec-test', use: 'sig', alg: 'ES256' };

    const keys = await retrieveSigningKeys([rsaJwk, ecJwk]);
    assert.equal(keys.length, 2);
    assert.equal(keys[0].kid, 'rsa-test');
    assert.match(keys[0].getPublicKey(), /BEGIN PUBLIC KEY/);
    assert.equal(keys[1].kid, 'ec-test');
    assert.match(keys[1].getPublicKey(), /BEGIN PUBLIC KEY/);
  });
});
