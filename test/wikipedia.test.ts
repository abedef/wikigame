import { describe, expect, it } from 'vitest';
import { randomArticle } from '../src/worker/wikipedia';

/** Slows every draw from the stubbed Wikipedia; see vitest.config.ts. */
const setDelay = (ms: number) => fetch(`http://stub.control/?delay=${ms}`);

describe('drawing from Wikipedia', () => {
	it('gives up on a draw that hangs, rather than holding the round up forever', async () => {
		await setDelay(1000);
		try {
			const started = Date.now();
			await expect(randomArticle(undefined, undefined, undefined, 200)).rejects.toThrow();
			// One deadline for the whole draw, not one per attempt.
			expect(Date.now() - started).toBeLessThan(900);
		} finally {
			await setDelay(0);
		}
	});
});
