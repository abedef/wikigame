import { describe, expect, it } from 'vitest';
import { isAllowedAsset, rewriteForReading } from '../src/lib/server/article-html';

const wrap = (body: string) => `<html><head></head><body>${body}</body></html>`;

describe('the in-game copy of an article', () => {
	it('takes the links out, which is the rule it exists to enforce', () => {
		const out = rewriteForReading(wrap('<p>See <a href="/wiki/Other">Other</a> too.</p>'), 'en');
		expect(out).not.toContain('href="/wiki/Other"');
		expect(out).toContain('<a>');
		// The words survive; only the way out of the page goes.
		expect(out).toContain('Other');
	});

	it('drops scripts, which the policy would refuse to run in any case', () => {
		const out = rewriteForReading(wrap('<script>fetch("/steal")</script><p>Text</p>'), 'en');
		expect(out).not.toMatch(/<script/i);
		expect(out).toContain('<p>Text</p>');
	});

	it("serves Wikipedia's own stylesheet through us rather than dropping it", () => {
		const out = rewriteForReading(
			'<html><head><link rel="stylesheet" href="//meta.wikimedia.org/api/rest_v1/data/css/mobile/base"></head><body></body></html>',
			'fr'
		);
		expect(out).not.toContain('meta.wikimedia.org/api/rest_v1/data/css');
		// The activity may only load what comes from its own proxy domain.
		expect(out).toContain('/api/article-style/fr');
	});

	it('routes pictures through us instead of throwing them away', () => {
		const out = rewriteForReading(
			wrap('<img src="//upload.wikimedia.org/wikipedia/commons/a/ab/Example.jpg">'),
			'en'
		);
		expect(out).toContain('/api/article-asset?u=');
		expect(out).toContain(encodeURIComponent('https://upload.wikimedia.org'));
		// An article about a place is much less use without its pictures.
		expect(out).toContain('<img');
	});

	it('rewrites every candidate in a srcset, not just the first', () => {
		const out = rewriteForReading(
			wrap('<img srcset="//upload.wikimedia.org/a.png 1x, //upload.wikimedia.org/b.png 2x">'),
			'en'
		);
		expect(out.match(/\/api\/article-asset/g)).toHaveLength(2);
		expect(out).toContain('1x');
		expect(out).toContain('2x');
	});

	it('leaves the prose and its structure alone', () => {
		const article =
			'<h2>History</h2><p>A village.</p><table class="infobox"><tr><td>1938</td></tr></table>';
		expect(rewriteForReading(wrap(article), 'en')).toContain(article);
	});

	it('decodes &amp; in a picture URL once, so the upstream gets the URL it sent', () => {
		const out = rewriteForReading(
			wrap('<img src="//upload.wikimedia.org/a.png?x=1&amp;utm_campaign=y">'),
			'en'
		);
		expect(out).toContain('%26utm_campaign');
		expect(out).not.toContain('amp%3B');
	});

	it('marks the document with the language it is written in', () => {
		expect(rewriteForReading(wrap('<p>Bonjour</p>'), 'fr')).toContain('<html lang="fr"');
		// One Wikipedia already set is left alone.
		const own = rewriteForReading('<html lang="de"><head></head><body></body></html>', 'fr');
		expect(own).toContain('<html lang="de"');
		expect(own).not.toContain('lang="fr"');
	});

	it('preserves srcset filenames that contain commas', () => {
		const out = rewriteForReading(
			wrap(
				'<img srcset="//upload.wikimedia.org/Map_of_Paris,_France.png 1x, //upload.wikimedia.org/Map_of_Lyon,_France.png 2x">'
			),
			'en'
		);
		expect(out).toContain(
			encodeURIComponent('https://upload.wikimedia.org/Map_of_Paris,_France.png')
		);
		expect(out).toContain(
			encodeURIComponent('https://upload.wikimedia.org/Map_of_Lyon,_France.png')
		);
	});

	it('routes extensionless Wikimedia math/render SVGs through the asset proxy', () => {
		const out = rewriteForReading(
			wrap('<img src="https://wikimedia.org/api/rest_v1/media/math/render/svg/abc123">'),
			'en'
		);
		expect(out).toContain(
			`/api/article-asset?u=${encodeURIComponent('https://wikimedia.org/api/rest_v1/media/math/render/svg/abc123')}`
		);
	});

	it('strips anchor attributes even when a title attribute contains >', () => {
		const out = rewriteForReading(
			wrap('<p><a title="A > B" href="/wiki/X">A &gt; B</a></p>'),
			'en'
		);
		expect(out).toContain('<p><a>A &gt; B</a></p>');
		expect(out).not.toContain('/wiki/X');
		expect(out).not.toContain('title=');
	});

	it('replaces lazy-load placeholder spans with proxied images', () => {
		const out = rewriteForReading(
			wrap(
				'<span class="pcs-lazy-load-placeholder" data-src="//upload.wikimedia.org/a.png" data-srcset="//upload.wikimedia.org/a.png 1x, //upload.wikimedia.org/b.png 2x" data-alt="Diagram" data-width="120"><span></span></span>'
			),
			'en'
		);
		expect(out).not.toContain('pcs-lazy-load-placeholder');
		expect(out).toContain('<img class="mw-file-element"');
		expect(out).toContain(encodeURIComponent('https://upload.wikimedia.org/a.png'));
		expect(out).toContain('alt="Diagram"');
		expect(out).toContain('width="120"');
	});

	it('injects dark-mode overrides and color-scheme metadata', () => {
		const out = rewriteForReading(wrap('<p>Text</p>'), 'en');
		expect(out).toContain('<meta name="color-scheme" content="light dark">');
		expect(out).toContain('prefers-color-scheme: dark');
	});
});

describe('the picture proxy allowlist', () => {
	it("lets Wikimedia's thumbnail host through, which serves most article pictures", () => {
		expect(
			isAllowedAsset(
				new URL('https://thumb.wikimedia.org/wikipedia/commons/thumb/a/b/x.jpg/250px-x.jpg')
			)
		).toBe(true);
		expect(isAllowedAsset(new URL('https://upload.wikimedia.org/x.png'))).toBe(true);
	});

	it('refuses anywhere else, and anything not over https', () => {
		expect(isAllowedAsset(new URL('https://evil.example/x.png'))).toBe(false);
		expect(isAllowedAsset(new URL('http://upload.wikimedia.org/x.png'))).toBe(false);
	});
});
