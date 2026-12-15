import { expect, test } from '@playwright/test';
import { createRoom, seatBots } from './table';

test.describe('the front page', () => {
	test('says what it is in the tab and the search result', async ({ page }) => {
		await page.goto('/');
		await expect(page).toHaveTitle(/Wikipedia bluffing/);
	});

	test('never scrolls sideways, at any phone width', async ({ page }) => {
		await page.goto('/');
		// 320 is about the narrowest screen still in use; the wordmark is sized in
		// vw and cannot wrap, so it has overflowed here before.
		for (const width of [320, 360, 375, 414]) {
			await page.setViewportSize({ width, height: 720 });
			const overflows = await page.evaluate(
				() => document.documentElement.scrollWidth > document.documentElement.clientWidth
			);
			expect(overflows, `horizontal overflow at ${width}px`).toBe(false);
		}
	});

	test('turns a bad room code down without leaving the page', async ({ page }) => {
		await page.goto('/');
		await page.getByLabel('Got a room code?').fill('!!');
		await page.getByRole('button', { name: 'Join' }).click();

		await expect(page.getByText('Room codes are four letters and numbers.')).toBeVisible();
		await expect(page).toHaveURL('/');
		// Tied to the field it is about, so a screen reader says so on the field.
		await expect(page.getByLabel('Got a room code?')).toHaveAttribute('aria-invalid', 'true');
	});

	test('turns down a code nobody is playing in', async ({ page, baseURL }) => {
		// Reserved, so the code is well formed, but nobody has sat down in it.
		const code = await createRoom(baseURL!);
		await page.goto('/');
		await page.getByLabel('Got a room code?').fill(code);
		await page.getByRole('button', { name: 'Join' }).click();

		await expect(page.getByText(`Nobody is in room ${code}.`)).toBeVisible();
		await expect(page).toHaveURL('/');
	});

	test('keeps the name field open with an error when an invisible name is saved', async ({
		page
	}) => {
		await page.goto('/');
		await page.getByRole('button', { name: 'Change' }).click();
		const input = page.getByLabel('Your name');
		await input.fill('\u200b\u200b');
		await page.getByRole('button', { name: 'Save' }).click();

		await expect(page.getByText('Names need at least one character.')).toBeVisible();
		await expect(input).toBeVisible();
		await expect(input).toHaveAttribute('aria-invalid', 'true');
	});

	test('hosting opens a room', async ({ page }) => {
		await page.goto('/');
		await page.getByRole('button', { name: 'Host a new game' }).click();
		await expect(page).toHaveURL(/\/room\/[A-Z0-9]{4}$/);
		await expect(page.getByRole('heading', { name: 'Lobby' })).toBeVisible();
	});

	test('joining by code lands in that room, however you type it', async ({ page, baseURL }) => {
		const code = await createRoom(baseURL!);
		// Somebody has to be in it, as the host always is by the time anyone can
		// read the code off their screen.
		const table = await seatBots(baseURL!, code, 1);
		try {
			await page.goto('/');
			// Codes get read out loud and typed back in lower case.
			await page.getByLabel('Got a room code?').fill(code.toLowerCase());
			await page.getByRole('button', { name: 'Join' }).click();
			await expect(page).toHaveURL(`/room/${code}`);
		} finally {
			table.close();
		}
	});
});

test.describe('a page that is not there', () => {
	test("says so in the game's own words, with a way back", async ({ page }) => {
		const response = await page.goto('/nope');
		expect(response?.status()).toBe(404);
		await expect(page).toHaveTitle(/Page not found/);
		await expect(page.getByRole('link', { name: 'Back to the start' })).toHaveAttribute(
			'href',
			'/'
		);
	});

	test('tells someone who mistyped a room link what a code looks like', async ({ page }) => {
		const response = await page.goto('/room/ZZ');
		expect(response?.status()).toBe(404);
		await expect(page.getByText('That is not a room code')).toBeVisible();
	});

	test('sits where every other error page does', async ({ page }) => {
		// The room route anchors a game to the top of the screen; the error that
		// route can throw is not a game and should not move.
		const placement = async (path: string) => {
			await page.goto(path);
			return page
				.locator('main')
				.evaluate((main) => getComputedStyle(main.parentElement!).justifyContent);
		};
		expect(await placement('/nope')).toBe('center');
		expect(await placement('/room/ZZ')).toBe('center');
	});
});

test.describe('crawlers', () => {
	test('are told where the site is and what is on it', async ({ request }) => {
		const robots = await request.get('/robots.txt');
		expect(robots.status()).toBe(200);
		expect(robots.headers()['content-type']).toMatch(/^text\/plain/);
		const body = await robots.text();
		expect(body).toMatch(/^User-agent: \*$/m);
		expect(body).toMatch(/^Sitemap: https:\/\/citationneededgame\.com\/sitemap\.xml$/m);
		// Room pages say noindex themselves, and a crawler barred from them would
		// never read it.
		expect(body).not.toMatch(/^Disallow: \S/m);

		const sitemap = await request.get('/sitemap.xml');
		expect(sitemap.status()).toBe(200);
		expect(sitemap.headers()['content-type']).toMatch(/xml/);
		expect(await sitemap.text()).toContain('<loc>https://citationneededgame.com/</loc>');
	});
});
