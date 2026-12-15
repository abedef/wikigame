import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => {
	const host = env.CANONICAL_HOST?.trim() || 'citationneededgame.com';
	const xml =
		`<?xml version="1.0" encoding="UTF-8"?>\n` +
		`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
		`\t<url>\n` +
		`\t\t<loc>https://${host}/</loc>\n` +
		`\t</url>\n` +
		`</urlset>\n`;
	return new Response(xml, {
		headers: { 'Content-Type': 'application/xml; charset=utf-8' }
	});
};
