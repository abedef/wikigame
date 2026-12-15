import { env } from '$env/dynamic/private';
import { isAllowedAsset } from '$lib/server/article-html';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

const DEFAULT_USER_AGENT = 'CitationNeeded/0.1 (https://github.com/abedef/wikigame)';
const MAX_REDIRECTS = 3;
const ASSET_TIMEOUT_MS = 10_000;

/**
 * Images for the article view, fetched through us.
 *
 * They live on Wikimedia's upload hosts, which the activity is not allowed to
 * load directly, and an article about a place or a person is much less use to
 * somebody who has to describe it if the pictures are missing.
 *
 * The allowlist is the whole security story: this endpoint must never become a
 * way to make our worker fetch an arbitrary URL on someone's behalf. It lives
 * beside the rewriting in article-html.ts, so the two are changed together.
 */
export const GET: RequestHandler = async ({ url, setHeaders }) => {
	const target = url.searchParams.get('u');
	if (!target) throw error(400, 'No asset.');

	let current: URL;
	try {
		current = new URL(target);
	} catch {
		throw error(400, 'Not a URL.');
	}
	if (!isAllowedAsset(current)) {
		throw error(403, 'Not an allowed asset host.');
	}

	const userAgent = env.WIKIPEDIA_USER_AGENT || DEFAULT_USER_AGENT;
	const deadline = AbortSignal.timeout(ASSET_TIMEOUT_MS);
	let response: Response | null = null;

	for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
		response = await fetch(current, {
			signal: deadline,
			redirect: 'manual',
			headers: { 'User-Agent': userAgent }
		});
		if (response.status >= 300 && response.status < 400) {
			const location = response.headers.get('location');
			if (!location || hop === MAX_REDIRECTS) {
				throw error(502, 'Could not fetch that.');
			}
			let next: URL;
			try {
				next = new URL(location, current);
			} catch {
				throw error(400, 'Not a URL.');
			}
			if (!isAllowedAsset(next)) {
				throw error(403, 'Not an allowed asset host.');
			}
			current = next;
			continue;
		}
		break;
	}

	if (!response || !response.ok) {
		throw error(response?.status === 404 ? 404 : 502, 'Could not fetch that.');
	}

	const type = response.headers.get('content-type') ?? '';
	// Only ever hand back a picture, whatever the upstream decides to send.
	if (!type.startsWith('image/')) throw error(415, 'Not an image.');

	setHeaders({
		'Content-Type': type,
		'Cache-Control': 'public, max-age=86400, immutable',
		'Content-Security-Policy': "default-src 'none'; sandbox",
		'X-Content-Type-Options': 'nosniff',
		// A copy of Wikimedia's picture, not ours to be found by.
		'X-Robots-Tag': 'noindex'
	});
	return new Response(response.body);
};
