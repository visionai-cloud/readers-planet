import { describe, expect, it } from 'vitest';
import { breadcrumbJsonLd, checkSiteConfig, jsonLd, siteUrl } from './site';

describe('siteUrl', () => {
  it('is SITE_URL, without a trailing slash', () => {
    expect(siteUrl({ SITE_URL: 'https://readersplanet.pk/' })).toBe('https://readersplanet.pk');
  });

  it('falls back to the local server outside production', () => {
    expect(siteUrl({})).toBe('http://localhost:3000');
  });
});

describe('checkSiteConfig', () => {
  it('stops a production server without SITE_URL, or with one that is not an http(s) origin', () => {
    expect(() => checkSiteConfig({ NODE_ENV: 'production' })).toThrow(/SITE_URL/);
    expect(() => checkSiteConfig({ NODE_ENV: 'production', SITE_URL: 'readersplanet.pk' })).toThrow(/SITE_URL/);
    expect(() => checkSiteConfig({ NODE_ENV: 'production', SITE_URL: 'https://readersplanet.pk/shop' })).toThrow(
      /SITE_URL/,
    );
    expect(() => checkSiteConfig({ NODE_ENV: 'production', SITE_URL: 'https://readersplanet.pk' })).not.toThrow();
    expect(() => checkSiteConfig({ NODE_ENV: 'development' })).not.toThrow();
  });
});

describe('checkSiteConfig at launch', () => {
  it('refuses a local address once the site is open to search engines (a stack started with local defaults)', () => {
    for (const SITE_URL of ['http://localhost:8080', 'http://127.0.0.1:3000']) {
      expect(() => checkSiteConfig({ NODE_ENV: 'production', ALLOW_INDEXING: 'true', SITE_URL })).toThrow(/SITE_URL/);
    }
    expect(() =>
      checkSiteConfig({ NODE_ENV: 'production', ALLOW_INDEXING: 'true', SITE_URL: 'https://readersplanet.pk' }),
    ).not.toThrow();
    // Local production builds (Compose, CI) are not indexed, so a local address is right there.
    expect(() => checkSiteConfig({ NODE_ENV: 'production', SITE_URL: 'http://localhost:8080' })).not.toThrow();
  });
});

describe('breadcrumbJsonLd', () => {
  it('lists the trail with absolute URLs, in order', () => {
    expect(
      breadcrumbJsonLd('https://readersplanet.pk', [
        { name: 'Home', path: '/' },
        { name: 'Fiction', path: '/categories/fiction' },
      ]),
    ).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://readersplanet.pk/' },
        { '@type': 'ListItem', position: 2, name: 'Fiction', item: 'https://readersplanet.pk/categories/fiction' },
      ],
    });
  });
});

describe('jsonLd', () => {
  it('serializes for a script tag, so catalog text cannot close it', () => {
    const out = jsonLd({ name: '</script><script>alert(1)</script>' });
    expect(out).not.toContain('<');
    expect(JSON.parse(out)).toEqual({ name: '</script><script>alert(1)</script>' });
  });
});
