/**
 * A readable copy of a Wikipedia article, served from our own origin.
 *
 * Wikipedia will not be framed — mobile-html answers with
 * `x-frame-options: SAMEORIGIN` and `frame-ancestors 'self'` — but it does send
 * `access-control-allow-origin: *`, so we can fetch it and serve our own copy.
 *
 * That turns out to be what the game wants anyway. Rewriting the markup lets us
 * take the links out, so a reader gets the one article and cannot wander into
 * another one, by accident or otherwise. Their minute is spent on the thing
 * everybody else will be asked about.
 */

/**
 * Where the picture proxy may fetch from. The allowlist is the whole security
 * story for /api/article-asset: that endpoint must never become a way to make
 * our worker fetch an arbitrary URL on someone's behalf. thumb.wikimedia.org is
 * where most of an article's pictures are served from.
 */
const ALLOWED_ASSET_HOSTS = new Set([
	'upload.wikimedia.org',
	'thumb.wikimedia.org',
	'meta.wikimedia.org',
	'commons.wikimedia.org',
	'wikimedia.org'
]);

export function isAllowedAsset(url: URL): boolean {
	return url.protocol === 'https:' && ALLOWED_ASSET_HOSTS.has(url.hostname);
}

const MOBILE_HTML = (language: string, title: string) =>
	`https://${language}.wikipedia.org/api/rest_v1/page/mobile-html/${encodeURIComponent(title)}`;

const FETCH_TIMEOUT_MS = 10_000;

function decodeUrlEntities(raw: string): string {
	return raw.replace(/&(?:amp|#38|#x26);/gi, '&');
}

function escapeAttr(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

function rewriteAssetUrl(raw: string): string {
	// The value comes out of an attribute, so it may be entity-encoded; left
	// as it is, the upstream would be asked for a literal "&amp;".
	const decoded = decodeUrlEntities(raw.trim());
	const absolute = decoded.startsWith('//') ? `https:${decoded}` : decoded;
	try {
		const parsed = new URL(absolute);
		if (isAllowedAsset(parsed)) {
			return `/api/article-asset?u=${encodeURIComponent(parsed.toString())}`;
		}
	} catch {
		// Relative or unparseable URLs stay untouched (and are blocked by CSP if external).
	}
	return raw;
}

/**
 * Parse an HTML srcset attribute following the HTML spec's splitting rules so
 * commas inside filenames (common on Wikimedia Commons, e.g. `Paris,_France.jpg`)
 * are kept intact rather than split into broken fragments.
 */
function rewriteSrcset(raw: string): string {
	const candidates: string[] = [];
	const len = raw.length;
	let i = 0;

	const isSpace = (ch: string) =>
		ch === ' ' || ch === '\t' || ch === '\n' || ch === '\f' || ch === '\r';

	while (i < len) {
		while (i < len && (isSpace(raw[i]) || raw[i] === ',')) i++;
		if (i >= len) break;

		const urlStart = i;
		while (i < len && !isSpace(raw[i])) i++;
		let url = raw.slice(urlStart, i);

		if (url.endsWith(',')) {
			url = url.replace(/,+$/, '');
			if (url) candidates.push(rewriteAssetUrl(url));
			continue;
		}

		while (i < len && isSpace(raw[i])) i++;
		const descStart = i;
		while (i < len && raw[i] !== ',') i++;
		const desc = raw.slice(descStart, i).trim();
		if (i < len && raw[i] === ',') i++;

		const rewritten = rewriteAssetUrl(url);
		candidates.push(desc ? `${rewritten} ${desc}` : rewritten);
	}

	return candidates.join(', ');
}

type ParsedAttr = {
	name: string;
	lower: string;
	value: string | null;
};

type ParsedTag = {
	tagLower: string;
	attrs: ParsedAttr[];
	selfClosing: boolean;
	endIndex: number;
};

function parseOpeningTag(html: string, start: number): ParsedTag | null {
	const len = html.length;
	let i = start + 1;
	if (i >= len || !/[a-zA-Z]/.test(html[i])) return null;

	while (i < len && !/[\s/>]/.test(html[i])) i++;
	const tagLower = html.slice(start + 1, i).toLowerCase();
	const attrs: ParsedAttr[] = [];
	let selfClosing = false;

	while (i < len) {
		while (i < len && /\s/.test(html[i])) i++;
		if (i >= len) return null;
		if (html[i] === '>') {
			return { tagLower, attrs, selfClosing, endIndex: i + 1 };
		}
		if (html[i] === '/' && html[i + 1] === '>') {
			selfClosing = true;
			return { tagLower, attrs, selfClosing, endIndex: i + 2 };
		}
		if (html[i] === '/') {
			i++;
			continue;
		}

		const nameStart = i;
		while (i < len && !/[\s=/>]/.test(html[i])) i++;
		const name = html.slice(nameStart, i);
		if (!name) {
			i++;
			continue;
		}

		while (i < len && /\s/.test(html[i])) i++;
		let value: string | null = null;
		if (i < len && html[i] === '=') {
			i++;
			while (i < len && /\s/.test(html[i])) i++;
			if (i < len && (html[i] === '"' || html[i] === "'")) {
				const quote = html[i++];
				const valStart = i;
				while (i < len && html[i] !== quote) i++;
				value = html.slice(valStart, i);
				if (i < len && html[i] === quote) i++;
			} else {
				const valStart = i;
				while (i < len && !/[\s>]/.test(html[i])) i++;
				value = html.slice(valStart, i);
			}
		}

		attrs.push({ name, lower: name.toLowerCase(), value });
	}

	return null;
}

function getAttr(attrs: ParsedAttr[], lowerName: string): string | null {
	return attrs.find((attr) => attr.lower === lowerName)?.value ?? null;
}

function serializeTag(tagName: string, attrs: ParsedAttr[], selfClosing = false): string {
	const parts = [tagName];
	for (const attr of attrs) {
		if (attr.value === null) {
			parts.push(attr.name);
		} else {
			parts.push(`${attr.name}="${escapeAttr(attr.value)}"`);
		}
	}
	return `<${parts.join(' ')}${selfClosing ? ' /' : ''}>`;
}

/**
 * Rewrite Wikipedia's own markup so it can be served from here.
 *
 * The aim is the article as Wikipedia renders it — its stylesheet, its
 * infoboxes, its pictures — with two things taken away. Scripts go because the
 * page is served under a policy that forbids them and framed in a sandbox that
 * would not run them anyway. Links go because that is the rule the reader plays
 * under: they get this article and cannot wander into another.
 *
 * Everything else that travels does so through us, because an activity may only
 * load what comes from its own proxy domain.
 */
export function rewriteForReading(html: string, language: string): string {
	const safeLang = /^[a-z]{2,8}$/.test(language) ? language : 'en';
	const headInjection = `<meta name="color-scheme" content="light dark"><link rel="stylesheet" href="/api/article-style/${safeLang}"><style>${OVERRIDES}</style>`;

	let out = '';
	let i = 0;
	const len = html.length;

	while (i < len) {
		const lt = html.indexOf('<', i);
		if (lt === -1) {
			out += html.slice(i);
			break;
		}
		if (lt > i) {
			out += html.slice(i, lt);
			i = lt;
		}

		if (html.startsWith('<!--', i)) {
			const end = html.indexOf('-->', i + 4);
			if (end === -1) {
				out += html.slice(i);
				break;
			}
			out += html.slice(i, end + 3);
			i = end + 3;
			continue;
		}

		if (html[i + 1] === '!' || html[i + 1] === '?') {
			const end = html.indexOf('>', i + 2);
			if (end === -1) {
				out += html.slice(i);
				break;
			}
			out += html.slice(i, end + 1);
			i = end + 1;
			continue;
		}

		if (html[i + 1] === '/') {
			const end = html.indexOf('>', i + 2);
			if (end === -1) {
				out += html.slice(i);
				break;
			}
			const closingName = html
				.slice(i + 2, end)
				.trim()
				.toLowerCase();
			if (closingName === 'head') {
				out += headInjection;
			}
			out += html.slice(i, end + 1);
			i = end + 1;
			continue;
		}

		const parsed = parseOpeningTag(html, i);
		if (!parsed) {
			out += '<';
			i++;
			continue;
		}

		if (parsed.tagLower === 'script') {
			if (parsed.selfClosing) {
				i = parsed.endIndex;
				continue;
			}
			const rest = html.slice(parsed.endIndex);
			const closeMatch = /<\/script\b[^>]*>/i.exec(rest);
			i = closeMatch ? parsed.endIndex + closeMatch.index + closeMatch[0].length : len;
			continue;
		}

		if (parsed.tagLower === 'base') {
			i = parsed.endIndex;
			continue;
		}

		if (parsed.tagLower === 'link') {
			const rel = getAttr(parsed.attrs, 'rel');
			const relTokens = rel ? rel.toLowerCase().split(/\s+/) : [];
			if (relTokens.includes('stylesheet')) {
				i = parsed.endIndex;
				continue;
			}
			out += html.slice(i, parsed.endIndex);
			i = parsed.endIndex;
			continue;
		}

		if (parsed.tagLower === 'a') {
			out += '<a>';
			i = parsed.endIndex;
			continue;
		}

		if (parsed.tagLower === 'html') {
			const hasLang = parsed.attrs.some((attr) => attr.lower === 'lang');
			if (hasLang) {
				out += html.slice(i, parsed.endIndex);
			} else {
				out += serializeTag('html', [
					{ name: 'lang', lower: 'lang', value: safeLang },
					...parsed.attrs
				]);
			}
			i = parsed.endIndex;
			continue;
		}

		// Wikipedia defers its images: what ships is a placeholder span carrying
		// the real URL in data-src, which their script swaps for an <img> once
		// it scrolls into view. No script runs here, so the swap is done now.
		if (parsed.tagLower === 'span') {
			const cls = getAttr(parsed.attrs, 'class') ?? '';
			const dataSrc = getAttr(parsed.attrs, 'data-src');
			if (cls.split(/\s+/).includes('pcs-lazy-load-placeholder') && dataSrc) {
				const imgAttrs: ParsedAttr[] = [
					{ name: 'class', lower: 'class', value: 'mw-file-element' },
					{ name: 'src', lower: 'src', value: rewriteAssetUrl(dataSrc) }
				];
				const dataSrcset = getAttr(parsed.attrs, 'data-srcset');
				if (dataSrcset) {
					imgAttrs.push({ name: 'srcset', lower: 'srcset', value: rewriteSrcset(dataSrcset) });
				}
				for (const name of ['alt', 'width', 'height'] as const) {
					const found = getAttr(parsed.attrs, `data-${name}`);
					if (found) imgAttrs.push({ name, lower: name, value: found });
				}
				out += serializeTag('img', imgAttrs);

				let nextIndex = parsed.endIndex;
				if (!parsed.selfClosing) {
					const placeholderTail = /^\s*(?:<span\b[^>]*>\s*<\/span>\s*)?<\/span>/i.exec(
						html.slice(nextIndex)
					);
					if (placeholderTail) {
						nextIndex += placeholderTail[0].length;
					}
				}
				i = nextIndex;
				continue;
			}
		}

		if (parsed.tagLower === 'img' || parsed.tagLower === 'source') {
			let modified = false;
			const rewrittenAttrs = parsed.attrs.map((attr) => {
				if (attr.lower === 'src' && attr.value) {
					const next = rewriteAssetUrl(attr.value);
					if (next !== attr.value) modified = true;
					return { ...attr, value: next };
				}
				if (attr.lower === 'srcset' && attr.value) {
					const next = rewriteSrcset(attr.value);
					if (next !== attr.value) modified = true;
					return { ...attr, value: next };
				}
				return attr;
			});
			out += modified
				? serializeTag(parsed.tagLower, rewrittenAttrs, parsed.selfClosing)
				: html.slice(i, parsed.endIndex);
			i = parsed.endIndex;
			continue;
		}

		out += html.slice(i, parsed.endIndex);
		i = parsed.endIndex;
	}

	return out;
}

/**
 * A short sheet on top of Wikipedia's own, for the handful of things that make
 * no sense in a game: the furniture that leads somewhere, and a reminder that
 * the words which look like links are not.
 */
const OVERRIDES = `
.pcs-edit-section-link, .pcs-edit-section-header, .mw-editsection, .navbox, .noprint { display: none !important }

/* Infoboxes arrive collapsed behind a "Quick facts" control that their script
   would open. Nothing is going to click it, and the table underneath is the
   most quotable thing on the page, so it starts open and the control goes. */
.pcs-collapse-table-content { display: block !important }
.pcs-collapse-table-collapsed-container, .pcs-collapse-table-collapse-text { display: none !important }
a { cursor: default !important; text-decoration: none !important; color: inherit !important }
body { -webkit-text-size-adjust: 100%; }

@media (prefers-color-scheme: dark) {
	html, body { background: #1b1e21 !important; color: #f8f9fa !important; }
	.pcs-card, .infobox, table.wikitable, .thumbinner, figure, .hatnote, .ambox, .mbox-small {
		background-color: #101418 !important;
		color: #f8f9fa !important;
		border-color: #3c4145 !important;
	}
	th, td { border-color: #3c4145 !important; color: inherit !important; }
	figcaption, .thumbcaption, .pcs-header-description { color: #a2a9b1 !important; }
}
`;

export type ArticlePage = { html: string; status: number };

export async function readableArticle(
	title: string,
	language: string,
	userAgent: string
): Promise<ArticlePage> {
	const response = await fetch(MOBILE_HTML(language, title), {
		signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
		headers: { 'User-Agent': userAgent, Accept: 'text/html' }
	});
	if (!response.ok) {
		return { status: response.status === 404 ? 404 : 502, html: '' };
	}

	// Their document, kept whole and rewritten in place, rather than a new one
	// built around an extract of it: the structure is most of what makes an
	// article readable.
	return { status: 200, html: rewriteForReading(await response.text(), language) };
}
