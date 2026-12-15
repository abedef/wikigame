import { cloudflareTest } from '@cloudflare/vitest-pool-workers';
import { defineConfig } from 'vitest/config';

/** Increments so every draw is a distinguishable article. */
let drawn = 0;
/** How long each draw takes. Tests set it through http://stub.control/?delay=N to open race windows. */
let delayMs = 0;
/** Whether draws should fail. Tests set it through http://stub.control/?fail=1. */
let failing = false;

/**
 * Everything the worker fetches goes through here, so the tests never touch the
 * network and a round is deterministic. Anything other than the Wikipedia
 * endpoint is refused rather than quietly allowed through.
 */
async function wikipediaStub(request: Request): Promise<Response> {
	const url = new URL(request.url);
	if (url.hostname === 'stub.control') {
		if (url.searchParams.has('delay')) delayMs = Number(url.searchParams.get('delay') ?? 0);
		if (url.searchParams.has('fail')) failing = url.searchParams.get('fail') === '1';
		return new Response('ok');
	}
	if (url.hostname === 'en.wikipedia.org' && url.pathname.endsWith('/page/random/summary')) {
		const failNow = failing;
		if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
		if (failNow) return new Response('upstream error', { status: 500 });
		drawn++;
		return Response.json({
			type: 'standard',
			title: `Article ${drawn}`,
			description: `the ${drawn}th thing`,
			extract: `A sufficiently long description of article ${drawn}. `.repeat(6),
			content_urls: { desktop: { page: `https://en.wikipedia.org/wiki/Article_${drawn}` } }
		});
	}
	return new Response(`tests do not reach the network: ${request.url}`, { status: 403 });
}

// The tests run inside workerd rather than node, so the durable object under
// test is the same code, on the same runtime, as the deployed one.
export default defineConfig({
	plugins: [
		cloudflareTest({
			wrangler: { configPath: './wrangler.dev.jsonc' },
			miniflare: {
				bindings: { SESSION_SECRET: 'test-secret-not-used-in-production' },
				outboundService: wikipediaStub
			}
		})
	],
	test: {
		include: ['test/**/*.test.ts']
	}
});
