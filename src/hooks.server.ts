import { LOCALE_COOKIE, resolveLocale } from '$lib/i18n';
import { normaliseRoomCode } from '$lib/room-code';
import { socialTags } from '$lib/server/social';
import type { Handle } from '@sveltejs/kit';

/**
 * Settle the locale once per request, before any load runs, and stamp it on the
 * document. A page whose <html lang> disagrees with its text is read wrongly by
 * screen readers and offered up for translation by the browser.
 */
export const handle: Handle = async ({ event, resolve }) => {
	event.locals.locale = resolveLocale(
		event.request.headers.get('accept-language'),
		event.cookies.get(LOCALE_COOKIE)
	);

	// Scrapers are served over TLS even when the worker sees a plain request, and
	// an http:// image URL in the card gets dropped by some of them.
	const url = new URL(event.url);
	if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') url.protocol = 'https:';

	// The route is matched before this hook runs, so an invite link can be told
	// apart here, and an unmatched 404 gets no homepage Open Graph card.
	const matched = event.route.id !== null;
	const inviteCode =
		event.route.id === '/room/[code]' ? normaliseRoomCode(event.params.code ?? '') : null;

	return resolve(event, {
		transformPageChunk: ({ html }) =>
			html
				.replace('%lang%', event.locals.locale)
				.replace('%social%', () =>
					matched ? socialTags(url, event.locals.locale, inviteCode) : ''
				)
	});
};
