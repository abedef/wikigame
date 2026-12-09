import { LOCALES, type Locale } from '../i18n';

const escape = (value: string) =>
	value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/**
 * The link preview. This game travels by somebody pasting a URL into a group
 * chat, so the card that paste turns into is most of the first impression.
 * Built from the request rather than in a page's <svelte:head> because og:url
 * and og:image have to be absolute, and only the request knows the origin.
 *
 * `url` is the request's URL with the scheme already settled. Its query is
 * never repeated: Discord launches the activity with its own parameters on the
 * front page, and those have no business in a card. An invite link gets a card
 * of its own that says what it is, so the person it was sent to knows they are
 * being asked into a game rather than shown a website.
 */
export function socialTags(url: URL, locale: Locale, inviteCode: string | null): string {
	const text = LOCALES[locale];
	const origin = url.origin;
	const title = inviteCode ? text.meta.inviteTitle : text.brand;
	const description = inviteCode ? text.meta.inviteDescription(inviteCode) : text.meta.description;

	const tags: [string, string][] = [
		['og:type', 'website'],
		['og:site_name', text.brand],
		['og:title', title],
		['og:description', description],
		['og:url', `${origin}${url.pathname}`],
		['og:image', `${origin}/og.png`],
		['og:image:width', '1200'],
		['og:image:height', '630'],
		['og:image:alt', text.meta.imageAlt],
		['og:locale', text.meta.ogLocale],
		['twitter:card', 'summary_large_image'],
		['twitter:title', title],
		['twitter:description', description],
		['twitter:image', `${origin}/og.png`],
		['twitter:image:alt', text.meta.imageAlt]
	];
	const lines = tags.map(([property, content]) =>
		property.startsWith('og:')
			? `<meta property="${property}" content="${escape(content)}" />`
			: `<meta name="${property}" content="${escape(content)}" />`
	);

	// The front page is the one page meant to be found, so it says where it
	// lives and what it is. Room pages are noindex and say neither.
	if (url.pathname === '/') {
		const site = JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'WebSite',
			name: text.brand,
			alternateName: text.meta.plainName,
			url: `${origin}/`
		}).replace(/</g, '\\u003c');
		lines.push(`<link rel="canonical" href="${escape(`${origin}/`)}" />`);
		lines.push(`<script type="application/ld+json">${site}</script>`);
	}

	return lines.join('\n\t\t');
}
