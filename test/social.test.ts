import { describe, expect, it } from 'vitest';
import { socialTags } from '../src/lib/server/social';

/** The content of one tag, by property or name. */
const tag = (html: string, key: string) =>
	new RegExp(`(?:property|name)="${key}" content="([^"]*)"`).exec(html)?.[1];

describe('the link preview', () => {
	it('gives an invite link a card of its own, pointing at the room', () => {
		const html = socialTags(new URL('https://x/room/ABCD'), 'en', 'ABCD');
		expect(tag(html, 'og:url')).toBe('https://x/room/ABCD');
		expect(tag(html, 'og:title')).toMatch(/invited/);
		expect(tag(html, 'og:description')).toContain('ABCD');
		expect(tag(html, 'twitter:title')).toBe(tag(html, 'og:title'));
		// Only the front page claims to be the canonical page.
		expect(html).not.toContain('rel="canonical"');
		expect(html).not.toContain('application/ld+json');
	});

	it('keeps the query out of the card, and names the front page as canonical', () => {
		// Discord launches the activity on the front page with its own parameters.
		const html = socialTags(new URL('https://x/?frame_id=1'), 'en', null);
		expect(tag(html, 'og:url')).toBe('https://x/');
		expect(html).not.toContain('frame_id');
		expect(html).toContain('<link rel="canonical" href="https://x/" />');

		const json = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)?.[1];
		expect(json).toBeDefined();
		const site = JSON.parse(json!);
		expect(site['@type']).toBe('WebSite');
		expect(site.name).toBe('[citation needed]');
		expect(site.url).toBe('https://x/');
	});

	it('names its locale the way Open Graph spells one', () => {
		const html = socialTags(new URL('https://x/'), 'en', null);
		expect(tag(html, 'og:locale')).toMatch(/^[a-z]{2}_[A-Z]{2}$/);
	});

	it('describes the picture for anyone who cannot see it', () => {
		const html = socialTags(new URL('https://x/'), 'en', null);
		expect(tag(html, 'og:image:alt')).toBeTruthy();
		expect(tag(html, 'twitter:image:alt')).toBe(tag(html, 'og:image:alt'));
	});
});
