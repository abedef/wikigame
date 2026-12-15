import { describe, expect, it } from 'vitest';
import { playerIdForDiscordUser, resolveDiscordName } from '../src/lib/server/discord';

describe('discord user mapping', () => {
	it('prefixes user ids so Discord seats never collide with web cookies', () => {
		expect(playerIdForDiscordUser('123456')).toBe('discord:123456');
	});

	it('prefers globalName, falling back to username when globalName is invisible', () => {
		expect(
			resolveDiscordName({
				id: '1',
				username: 'ada_lovelace',
				globalName: 'Ada',
				avatarUrl: null
			})
		).toBe('Ada');

		expect(
			resolveDiscordName({
				id: '2',
				username: 'ada_lovelace',
				globalName: '\u200b\u200d',
				avatarUrl: null
			})
		).toBe('ada_lovelace');

		expect(
			resolveDiscordName({
				id: '3',
				username: '\u200b',
				globalName: null,
				avatarUrl: null
			})
		).toBe('');
	});
});
