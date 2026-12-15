import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => {
	const host = env.CANONICAL_HOST?.trim() || 'citationneededgame.com';
	const body = `User-agent: *\nAllow: /\n\nSitemap: https://${host}/sitemap.xml\n`;
	return new Response(body, {
		headers: { 'Content-Type': 'text/plain; charset=utf-8' }
	});
};
