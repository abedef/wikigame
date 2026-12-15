import { expect, test, type Page } from '@playwright/test';
import { createRoom, seatBots, type Table } from './table';

let table: Table | null = null;
test.afterEach(async () => {
	table?.close();
	table = null;
	await setStubDelay(0);
	await setStubFailing(false);
});

/** Hold every draw from the Wikipedia stub up by this long. */
async function setStubDelay(ms: number) {
	await fetch(`http://localhost:${process.env.STUB_PORT ?? 8788}/__delay?ms=${ms}`);
}

/** Make every draw from the Wikipedia stub fail, or stop doing so. */
async function setStubFailing(on: boolean) {
	await fetch(`http://localhost:${process.env.STUB_PORT ?? 8788}/__fail?on=${on ? 1 : 0}`);
}

/** Join a room with bots already seated, ready up and start. */
async function startGame(page: Page, baseURL: string, readingSeconds = 15) {
	const code = await createRoom(baseURL);
	await page.goto(`/room/${code}`);

	// The browser has to be in the room before the bots are, or one of them takes
	// the host seat and the settings never render for us.
	await expect(page.getByRole('heading', { name: 'Lobby' })).toBeVisible();
	const readingTime = page.locator('input[type=number]').nth(2);
	await expect(readingTime).toBeVisible();

	table = await seatBots(baseURL, code, 2);
	await expect(page.getByText('Players (3)')).toBeVisible();

	// Host settings, in order: rounds, redraws, reading time. Shortened so a
	// round does not spend a minute of the suite's time waiting on a clock.
	await readingTime.fill(String(readingSeconds));
	await readingTime.blur();

	await page.getByRole('button', { name: "I'm ready" }).click();
	const start = page.getByRole('button', { name: 'Start the game' });
	await expect(start).toBeEnabled();
	await start.click();
	return code;
}

/**
 * Lock in, once there is something to lock in. The deal is a fetch to
 * Wikipedia, so the button is not there the instant the round starts, and the
 * guesser never gets one at all.
 */
async function settle(page: Page) {
	const lock = page.getByRole('button', { name: 'Lock this in' });
	const sittingOut = page.getByText("You're the guesser this round.");
	await expect(lock.or(sittingOut).first()).toBeVisible({ timeout: 30_000 });
	if (await lock.isVisible()) await lock.click();
}

/**
 * Make sure we are picking an article ourselves this round, abandoning the
 * round to pass the chair on if it landed on us.
 */
async function settleAsGuessee(page: Page) {
	const lock = page.getByRole('button', { name: 'Lock this in' });
	const sittingOut = page.getByText("You're the guesser this round.");
	await expect(lock.or(sittingOut).first()).toBeVisible({ timeout: 30_000 });
	if (await sittingOut.isVisible()) {
		await page.getByRole('button', { name: 'Abandon this round and deal again' }).click();
		await page.getByRole('button', { name: 'Press again to abandon this round' }).click();
		await expect(lock).toBeVisible({ timeout: 30_000 });
	}
}

/**
 * Get past the questioning. The bots only pick when the chair is theirs, so if
 * it landed on us nobody else is going to end this round.
 */
async function resolveQuestioning(page: Page) {
	await expect(page.getByRole('heading', { name: 'Questioning' })).toBeVisible({ timeout: 40_000 });
	const ours = page.getByText('Ask them anything you like.');
	if (await ours.isVisible().catch(() => false)) {
		const target = page.getByTestId('players').locator('li > button').first();
		await target.click();
		await target.click();
	}
}

test('a round runs from the lobby to the reveal', async ({ page, baseURL }) => {
	await startGame(page, baseURL!);

	// The screen was replaced, so focus goes to its new heading, and a screen
	// reader announces where the player now is.
	await expect(page.getByRole('heading', { name: 'Choosing articles' })).toBeFocused();
	await settle(page);

	await expect(page.getByRole('heading', { name: 'Reading' })).toBeVisible({ timeout: 30_000 });
	const done = page.getByRole('button', { name: "I'm done reading" });
	if (await done.isVisible().catch(() => false)) await done.click();

	await resolveQuestioning(page);

	// The reveal names who read it and publishes the text.
	await expect(page.getByRole('heading', { name: 'Reveal' })).toBeVisible({ timeout: 40_000 });
	await expect(
		page.getByRole('button', { name: /Start round 2|See the final scores/ })
	).toBeVisible();
});

test('everyone reads their own article, and can open it in place', async ({ page, baseURL }) => {
	await startGame(page, baseURL!, 30);
	await settleAsGuessee(page);
	await page.getByRole('button', { name: 'Lock this in' }).click();
	await expect(page.getByRole('heading', { name: 'Reading' })).toBeVisible({ timeout: 30_000 });

	// A guessee gets their own, in full, and can open the rest of it in place.
	await expect(page.getByText("Here's your article. Read it!")).toBeVisible();
	const open = page.getByRole('button', { name: 'Read the full article' });
	await expect(open).toBeVisible();

	// It opens here rather than in a tab: an activity iframe cannot open one,
	// and a reader who can follow links is reading something else.
	await open.click();
	await expect(page.locator('iframe')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Close the article' })).toBeVisible();
});

test('renaming in the lobby survives reloading the room', async ({ page, baseURL }) => {
	const code = await createRoom(baseURL!);
	await page.goto(`/room/${code}`);
	await expect(page.getByRole('heading', { name: 'Lobby' })).toBeVisible();

	await page.getByRole('button', { name: 'Change your name' }).click();
	await page.getByLabel('Your name').fill('Ada');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByTestId('players')).toContainText('Ada');

	await page.reload();
	await expect(page.getByRole('heading', { name: 'Lobby' })).toBeVisible();
	await expect(page.getByTestId('players')).toContainText('Ada');
});

test('the topic is a title only until the reveal publishes it', async ({ page, baseURL }) => {
	await startGame(page, baseURL!);
	await settle(page);
	await expect(page.getByRole('heading', { name: 'Reading' })).toBeVisible({ timeout: 30_000 });
	const done = page.getByRole('button', { name: "I'm done reading" });
	if (await done.isVisible().catch(() => false)) await done.click();

	await expect(page.getByRole('heading', { name: 'Questioning' })).toBeVisible({ timeout: 40_000 });

	// Measured before the round is resolved, or this reads the reveal.
	// Whatever else is on the questioning screen, none of it is article prose:
	// the longest thing there should be the guidance, not an extract.
	const longestAtQuestioning = await page.evaluate(() =>
		Math.max(...[...document.querySelectorAll('main p')].map((p) => p.textContent!.trim().length))
	);

	await resolveQuestioning(page);
	await expect(page.getByRole('heading', { name: 'Reveal' })).toBeVisible({ timeout: 40_000 });
	const longestAtReveal = await page.evaluate(() =>
		Math.max(...[...document.querySelectorAll('main p')].map((p) => p.textContent!.trim().length))
	);

	// The article arrives at the reveal and not before it.
	expect(longestAtReveal).toBeGreaterThan(longestAtQuestioning);
});

test('abandoning a round takes a second press', async ({ page, baseURL }) => {
	await startGame(page, baseURL!);

	// Wait for a stage that waits on us, so the round does not move on between
	// the two presses: our own picking, or our own questioning.
	const lock = page.getByRole('button', { name: 'Lock this in' });
	const asking = page.getByText('Ask them anything you like.');
	const done = page.getByRole('button', { name: "I'm done reading" });
	await expect(lock.or(asking).or(done).first()).toBeVisible({ timeout: 40_000 });
	if (await done.isVisible().catch(() => false)) await done.click();
	await expect(lock.or(asking).first()).toBeVisible({ timeout: 40_000 });

	const bot = table!.bots[0];
	const guesser = bot.state!.guesserId;

	await page.getByRole('button', { name: 'Abandon this round and deal again' }).click();
	const confirm = page.getByRole('button', { name: 'Press again to abandon this round' });
	await expect(confirm).toBeVisible();
	await page.waitForTimeout(500);
	expect(bot.state!.guesserId, 'one press must not abandon the round').toBe(guesser);

	await confirm.click();
	await expect.poll(() => bot.state!.guesserId).not.toBe(guesser);
});

test('a redraw shows it is working until the new article arrives', async ({ page, baseURL }) => {
	await startGame(page, baseURL!);
	await settleAsGuessee(page);

	await setStubDelay(3000);
	const redraw = page.getByRole('button', { name: /Redraw \(\d+ left\)/ });
	await redraw.click();
	const busy = page.getByRole('button', { name: 'Getting you an article…' });
	await expect(busy).toBeDisabled();
	await setStubDelay(0);
	await expect(redraw).toBeEnabled({ timeout: 10_000 });
});

test('a redraw after one that failed still shows it is working', async ({ page, baseURL }) => {
	await startGame(page, baseURL!);
	await settleAsGuessee(page);

	const redraw = page.getByRole('button', { name: /Redraw \(\d+ left\)/ });
	await setStubFailing(true);
	await redraw.click();
	await expect(page.getByText('Wikipedia is not answering.')).toBeVisible();
	await expect(redraw).toBeEnabled();
	await setStubFailing(false);

	// The redraw is spent, and the room says so, before the article is asked
	// for. That message clears the earlier error, and the clearing must not
	// give the button back while the article is still on its way.
	await setStubDelay(3000);
	await redraw.click();
	const busy = page.getByRole('button', { name: 'Getting you an article…' });
	await expect(busy).toBeDisabled();
	await page.waitForTimeout(1000);
	await expect(busy).toBeDisabled();
	await setStubDelay(0);
	await expect(redraw).toBeEnabled({ timeout: 10_000 });
});

test('a deal that is taking too long says how to get out of it', async ({ page, baseURL }) => {
	await setStubDelay(20_000);
	await startGame(page, baseURL!);

	// The guesser is waiting on nobody's article, so make sure it is not us.
	const dealing = page.getByText('Getting you an article…');
	const sittingOut = page.getByText("You're the guesser this round.");
	await expect(dealing.or(sittingOut).first()).toBeVisible();
	if (await sittingOut.isVisible()) {
		await page.getByRole('button', { name: 'Abandon this round and deal again' }).click();
		await page.getByRole('button', { name: 'Press again to abandon this round' }).click();
		await expect(sittingOut).toBeHidden();
	}

	await expect(page.getByText('Getting you an article…')).toBeVisible();
	await expect(
		page.getByText('Wikipedia is slow to answer. If nothing turns up, abandon the round below')
	).toBeVisible({ timeout: 12_000 });
});
