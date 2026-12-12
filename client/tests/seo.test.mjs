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

/**
 * Loads an app route file (robots/sitemap) with its local imports replaced by
 * injected values: `getSiteUrl` always, plus any extra `deps` such as a stubbed
 * `fetchPublishedPosts` for the blog entries in the sitemap.
 */
function loadRouteModule(relPath, deps = {}) {
  const source = readFileSync(resolve(__dirname, '..', relPath), 'utf8')
    .replace(/import\s*\{[^}]+\}\s*from\s*['"][^'"]+(siteUrl|publicBlog)['"];?\s*/g, '');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const injected = { getSiteUrl, ...deps };
  const mod = { exports: {} };
  const fn = new Function('exports', 'module', ...Object.keys(injected), outputText);
  fn(mod.exports, mod, ...Object.values(injected));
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
    assert.equal(getSiteUrl(), 'https://karyoflow.com');
  });

  it('ignores loopback NEXT_PUBLIC_CLIENT_URL in production unless NEXT_PUBLIC_SITE_URL is explicit', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.SITE_URL;
    process.env.NEXT_PUBLIC_CLIENT_URL = 'http://localhost:3000/';
    assert.equal(getSiteUrl(), 'https://karyoflow.com');

    process.env.NEXT_PUBLIC_CLIENT_URL = 'https://karyoflow.com';
    assert.equal(getSiteUrl(), 'https://karyoflow.com');
  });

  it('prefers NEXT_PUBLIC_SITE_URL and strips trailing paths/slashes', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://karyoflow.com/workspace/';
    assert.equal(getSiteUrl(), 'https://karyoflow.com');
  });

  it('robots allows public pages, disallows private areas, and points to sitemap.xml', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://karyoflow.com';
    const robots = loadRouteModule('app/robots.ts');
    const config = robots();
    const rule = Array.isArray(config.rules) ? config.rules[0] : config.rules;
    assert.equal(rule.userAgent, '*');
    assert.ok(Array.isArray(rule.allow) && rule.allow.includes('/'));
    assert.ok(Array.isArray(rule.disallow) && rule.disallow.includes('/admin/'));
    assert.ok(rule.disallow.includes('/dashboard'));
    assert.ok(rule.disallow.includes('/api/'));
    assert.ok(rule.disallow.includes('/intake/'));
    assert.equal(config.sitemap, 'https://karyoflow.com/sitemap.xml');
    assert.equal(config.host, 'https://karyoflow.com');
  });

  it('sitemap emits canonical public URLs, the blog and every published post', async () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://karyoflow.com';
    const pages = {
      1: { posts: [{ slug: 'first-post', publishedAt: '2026-12-01T00:00:00.000Z' }], totalPages: 2 },
      2: { posts: [{ slug: 'second-post', publishedAt: null }], totalPages: 2 },
    };
    const requested = [];
    const fetchPublishedPosts = async ({ page }) => {
      requested.push(page);
      return pages[page] || null;
    };
    const sitemap = loadRouteModule('app/sitemap.ts', { fetchPublishedPosts });
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);
    assert.deepEqual(urls, [
      'https://karyoflow.com/',
      'https://karyoflow.com/blog',
      'https://karyoflow.com/faq',
      'https://karyoflow.com/signup',
      'https://karyoflow.com/blog/first-post',
      'https://karyoflow.com/blog/second-post',
    ]);
    assert.deepEqual(requested, [1, 2]);
    assert.equal(entries[0].priority, 1.0);
    assert.ok(entries[4].lastModified instanceof Date);
  });

  it('sitemap still lists static pages when the blog API is unavailable', async () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://karyoflow.com';
    const sitemap = loadRouteModule('app/sitemap.ts', { fetchPublishedPosts: async () => null });
    const urls = (await sitemap()).map((e) => e.url);
    assert.deepEqual(urls, [
      'https://karyoflow.com/',
      'https://karyoflow.com/blog',
      'https://karyoflow.com/faq',
      'https://karyoflow.com/signup',
    ]);
  });

  it('robots lets crawlers into the public blog', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://karyoflow.com';
    const rule = [loadRouteModule('app/robots.ts')().rules].flat()[0];
    assert.ok(rule.allow.includes('/blog'));
    assert.ok(rule.allow.includes('/faq'));
    assert.ok(!rule.disallow.some((d) => d.startsWith('/blog')));
  });
});
