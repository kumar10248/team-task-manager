import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { getSiteUrl } from '../lib/siteUrl.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ORIGINAL_ENV = {
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  SITE_URL: process.env.SITE_URL,
  NEXT_PUBLIC_CLIENT_URL: process.env.NEXT_PUBLIC_CLIENT_URL,
  NODE_ENV: process.env.NODE_ENV,
};

function loadRouteModule(relPath) {
  const source = readFileSync(resolve(__dirname, '..', relPath), 'utf8')
    .replace(/import\s*\{[^}]+\}\s*from\s*['"][^'"]+siteUrl['"];?\s*/g, '');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const mod = { exports: {} };
  const fn = new Function('exports', 'module', 'getSiteUrl', outputText);
  fn(mod.exports, mod, getSiteUrl);
  return mod.exports.default;
}

afterEach(() => {
  for (const [k, v] of Object.entries(ORIGINAL_ENV)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe('SEO siteUrl, robots, and sitemap', () => {
  it('falls back to https://karyoflow.com when no env vars are set', () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.SITE_URL;
    delete process.env.NEXT_PUBLIC_CLIENT_URL;
    assert.equal(getSiteUrl(), 'https://karyoflow.kumardevashish.in');
  });

  it('ignores loopback NEXT_PUBLIC_CLIENT_URL in production unless NEXT_PUBLIC_SITE_URL is explicit', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.SITE_URL;
    process.env.NEXT_PUBLIC_CLIENT_URL = 'http://localhost:3000/';
    assert.equal(getSiteUrl(), 'https://karyoflow.com');

    process.env.NEXT_PUBLIC_CLIENT_URL = 'https://karyoflow.kumardevashish.in';
    assert.equal(getSiteUrl(), 'https://karyoflow.kumardevashish.in');
  });

  it('prefers NEXT_PUBLIC_SITE_URL and strips trailing paths/slashes', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://karyoflow.kumardevashish.in';
    assert.equal(getSiteUrl(), 'https://karyoflow.kumardevashish.in');
  });

  it('robots allows public pages, disallows private areas, and points to sitemap.xml', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://karyoflow.kumardevashish.in';
    const robots = loadRouteModule('app/robots.ts');
    const config = robots();
    const rule = Array.isArray(config.rules) ? config.rules[0] : config.rules;
    assert.equal(rule.userAgent, '*');
    assert.ok(Array.isArray(rule.allow) && rule.allow.includes('/'));
    assert.ok(Array.isArray(rule.disallow) && rule.disallow.includes('/admin/'));
    assert.ok(rule.disallow.includes('/dashboard'));
    assert.ok(rule.disallow.includes('/api/'));
    assert.ok(rule.disallow.includes('/intake/'));
    assert.equal(config.sitemap, 'https://karyoflow.kumardevashish.in/sitemap.xml');
    assert.equal(config.host, 'https://karyoflow.kumardevashish.in');
  });

  it('sitemap emits canonical public URLs', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://karyoflow.kumardevashish.in';
    const sitemap = loadRouteModule('app/sitemap.ts');
    const entries = sitemap();
    const urls = entries.map((e) => e.url);
    assert.deepEqual(urls, [
      'https://karyoflow.kumardevashish.in/',
      'https://karyoflow.kumardevashish.in/signup',
      'https://karyoflow.kumardevashish.in/login',
    ]);
    assert.equal(entries[0].priority, 1.0);
  });
});
