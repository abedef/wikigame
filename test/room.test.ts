import { env, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { PrivateState, RoomState, ServerMessage } from '../src/lib/protocol';

/**
 * Exercises the real durable object on the real runtime. Wikipedia is stubbed by
 * the outbound service in vitest.config.ts, so rounds are deterministic and the
 * tests never reach the network.
 */

type Client = {
	id: string;
	socket: WebSocket;
	state: RoomState | null;
	own: PrivateState | null;
	errors: Extract<ServerMessage, { type: 'error' }>[];
};

let rooms = 0;
const nextCode = () => `T${String(++rooms).padStart(3, '0')}`;
const tick = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));

async function join(code: string, id: string, name: string): Promise<Client> {
	const response = await env.ROOM.getByName(code).fetch(
		`http://room/ws?pid=${id}&code=${code}&name=${encodeURIComponent(name)}`,
		{ headers: { Upgrade: 'websocket' } }
	);
	const socket = response.webSocket!;
	const client: Client = { id, socket, state: null, own: null, errors: [] };
	socket.accept();
	socket.addEventListener('message', (event) => {
		const message = JSON.parse(String(event.data)) as ServerMessage;
		if (message.type === 'state') {
			client.state = message.state;
			client.own = message.private;
		} else if (message.type === 'error') {
			client.errors.push(message);
		}
	});
	await tick();
	return client;
}

const send = (client: Client, message: unknown) => client.socket.send(JSON.stringify(message));

async function waitFor(predicate: () => boolean, label: string, timeout = 5000): Promise<void> {
	const start = Date.now();
	while (Date.now() - start < timeout) {
		if (predicate()) return;
		await tick(25);
	}
	throw new Error(`timed out waiting for ${label}`);
}

/** A lobby of three, readied up, ready to start. */
async function lobby(code: string, settings?: Record<string, number>) {
	const clients = [
		await join(code, 'p1', 'Ada'),
		await join(code, 'p2', 'Brendan'),
		await join(code, 'p3', 'Cleo')
	];
	// Settings are lobby-only, so anything a test needs has to be set before the start.
	if (settings) send(clients[0], { type: 'set-settings', settings });
	for (const client of clients) send(client, { type: 'set-ready', ready: true });
	await tick();
	return clients;
}

describe('the lobby', () => {
	it('seats players and makes the first one host', async () => {
		const [ada, , cleo] = await lobby(nextCode());
		expect(ada.state!.players).toHaveLength(3);
		expect(ada.state!.players.filter((p) => p.isHost)).toHaveLength(1);
		expect(ada.state!.players.find((p) => p.isHost)!.id).toBe('p1');
		// Everyone sees the same room.
		expect(cleo.state!.players).toHaveLength(3);
	});

	it('refuses to start for anyone but the host', async () => {
		const [, brendan] = await lobby(nextCode());
		send(brendan, { type: 'start' });
		await waitFor(
			() => brendan.errors.at(-1)?.code === 'not-host',
			'brendan to be refused with not-host'
		);
	});

	it('refuses to start below the minimum', async () => {
		const code = nextCode();
		const ada = await join(code, 'p1', 'Ada');
		send(ada, { type: 'set-ready', ready: true });
		await tick();
		send(ada, { type: 'start' });
		await waitFor(
			() => ada.errors.at(-1)?.code === 'not-enough-players',
			'ada to be refused with not-enough-players'
		);
		expect(ada.state!.stage).toBe('lobby');
	});

	it('clamps settings and only lets the host change them', async () => {
		const [ada, brendan] = await lobby(nextCode());
		send(brendan, { type: 'set-settings', settings: { rounds: 3 } });
		await waitFor(
			() => brendan.errors.at(-1)?.code === 'not-host',
			'brendan to be refused with not-host'
		);

		send(ada, { type: 'set-settings', settings: { rounds: 9999, rerolls: -5 } });
		await tick();
		expect(ada.state!.settings.rounds).toBe(20);
		expect(ada.state!.settings.rerolls).toBe(0);
	});

	it('turns away a latecomer once the game is going', async () => {
		const code = nextCode();
		const [ada] = await lobby(code);
		send(ada, { type: 'start' });
		await waitFor(() => ada.state!.stage === 'picking', 'picking');

		const late = await join(code, 'p4', 'Dmitri');
		await waitFor(
			() => late.errors.at(-1)?.code === 'game-in-progress',
			'late to be refused with game-in-progress'
		);
		expect(ada.state!.players).toHaveLength(3);
	});
});

describe('a round', () => {
	it('deals to the guessees only, and keeps the text private', async () => {
		const code = nextCode();
		const clients = await lobby(code);
		send(clients[0], { type: 'start' });
		await waitFor(() => clients[0].state!.stage === 'picking', 'picking');

		const guesserId = clients[0].state!.guesserId!;
		const guesser = clients.find((c) => c.id === guesserId)!;
		const guessees = clients.filter((c) => c.id !== guesserId);

		await waitFor(() => guessees.every((c) => c.own!.candidate), 'articles dealt');
		expect(guesser.own!.candidate).toBeNull();
		// A candidate is a title and nothing else. Not the prose, and not
		// Wikipedia's one-line description either: announced with the topic that
		// would hand every bluffer the subject without their reading a word.
		for (const client of guessees) {
			expect(Object.keys(client.own!.candidate!)).toEqual(['title']);
			expect(client.own!.reading).toBeNull();
		}
		expect(clients[0].state!.article).toBeNull();
	});

	it('spends redraws and stops at zero', async () => {
		const code = nextCode();
		const clients = await lobby(code);
		send(clients[0], { type: 'set-settings', settings: { rerolls: 1 } });
		await tick();
		send(clients[0], { type: 'start' });
		await waitFor(() => clients[0].state!.stage === 'picking', 'picking');

		const guessee = clients.find((c) => c.id !== clients[0].state!.guesserId)!;
		await waitFor(() => !!guessee.own!.candidate, 'a candidate');
		const first = guessee.own!.candidate!.title;
		expect(guessee.own!.rerollsLeft).toBe(1);

		send(guessee, { type: 'reroll' });
		await waitFor(() => guessee.own!.candidate!.title !== first, 'a redraw');
		expect(guessee.own!.rerollsLeft).toBe(0);

		send(guessee, { type: 'reroll' });
		await waitFor(
			() => guessee.errors.at(-1)?.code === 'no-rerolls-left',
			'guessee to be refused with no-rerolls-left'
		);
	});

	it('gives everyone their own article to read, and tells nobody whose it is', async () => {
		const code = nextCode();
		const clients = await lobby(code);
		send(clients[0], { type: 'start' });
		await waitFor(() => clients[0].state!.stage === 'picking', 'picking');

		const guessees = clients.filter((c) => c.id !== clients[0].state!.guesserId);
		await waitFor(() => guessees.every((c) => c.own!.candidate), 'articles dealt');

		send(guessees[0], { type: 'lock-in' });
		await tick(100);
		expect(clients[0].state!.stage).toBe('picking');

		send(guessees[1], { type: 'lock-in' });
		await waitFor(() => clients[0].state!.stage === 'reading', 'reading');

		// Everybody reads, which is what stops the guesser spotting the one player
		// who is actually reading something.
		const reading = clients.filter((c) => c.own!.reading);
		expect(reading).toHaveLength(guessees.length);
		expect(reading.map((c) => c.id)).not.toContain(clients[0].state!.guesserId);

		// And each of them reads a different one: their own.
		const titles = reading.map((c) => c.own!.reading!.title);
		expect(new Set(titles).size).toBe(titles.length);
		for (const client of reading) {
			expect(client.own!.reading!.title).toBe(client.own!.candidate!.title);
			expect(client.own!.reading!.extract.length).toBeGreaterThan(0);
		}

		// Nobody is told whether theirs is the one that will come up. If they were,
		// everyone but the reader would stop reading.
		expect(clients.filter((c) => c.own!.isReader)).toHaveLength(0);
		expect(clients[0].state!.article).toBeNull();
		expect(clients[0].state!.readerId).toBeNull();
		expect(clients[0].state!.revealedArticle).toBeNull();
	});
});

/** Play up to the point where the guesser must name someone. */
async function playToQuestioning(code: string, settings?: Record<string, number>) {
	const clients = await lobby(code, settings);
	send(clients[0], { type: 'start' });
	await waitFor(() => clients[0].state!.stage === 'picking', 'picking');

	const guesserId = clients[0].state!.guesserId!;
	const guesser = clients.find((c) => c.id === guesserId)!;
	const guessees = clients.filter((c) => c.id !== guesserId);
	await waitFor(() => guessees.every((c) => c.own!.candidate), 'articles dealt');
	for (const client of guessees) send(client, { type: 'lock-in' });
	await waitFor(() => clients[0].state!.stage === 'reading', 'reading');

	// Nobody knows who the reader is until the questioning starts, so everyone
	// has to finish before it can.
	for (const client of guessees) send(client, { type: 'done-reading' });
	await waitFor(() => clients[0].state!.stage === 'questioning', 'questioning');

	const reader = clients.find((c) => c.own!.isReader)!;
	return { clients, guesser, reader, bluffer: guessees.find((c) => c.id !== reader.id)! };
}

describe('questioning and scoring', () => {
	it('waits for everyone to finish reading before the questions start', async () => {
		const code = nextCode();
		const clients = await lobby(code);
		send(clients[0], { type: 'start' });
		await waitFor(() => clients[0].state!.stage === 'picking', 'picking');
		const guessees = clients.filter((c) => c.id !== clients[0].state!.guesserId);
		await waitFor(() => guessees.every((c) => c.own!.candidate), 'articles dealt');
		for (const client of guessees) send(client, { type: 'lock-in' });
		await waitFor(() => clients[0].state!.stage === 'reading', 'reading');

		// One fast reader must not cut the clock short on everybody else.
		send(guessees[0], { type: 'done-reading' });
		await tick(100);
		expect(clients[0].state!.stage).toBe('reading');
		expect(guessees[0].own!.doneReading).toBe(true);
		expect(guessees[1].own!.doneReading).toBe(false);

		send(guessees[1], { type: 'done-reading' });
		await waitFor(() => clients[0].state!.stage === 'questioning', 'questioning');

		// The title is common knowledge now, and only now.
		expect(clients[0].state!.article!.title.length).toBeGreaterThan(0);
		expect(clients.filter((c) => c.own!.isReader)).toHaveLength(1);
		expect(clients[0].state!.readerId).toBeNull();
	});

	it('lets only the guesser name a reader', async () => {
		const { clients, bluffer, reader } = await playToQuestioning(nextCode());
		send(bluffer, { type: 'guess', playerId: reader.id });
		await waitFor(
			() => bluffer.errors.at(-1)?.code === 'not-guesser',
			'bluffer to be refused with not-guesser'
		);
		expect(clients[0].state!.stage).toBe('questioning');
	});

	it('pays the guesser and the reader when the reader is found', async () => {
		const { clients, guesser, reader } = await playToQuestioning(nextCode());
		send(guesser, { type: 'guess', playerId: reader.id });
		await waitFor(() => clients[0].state!.stage === 'reveal', 'reveal');

		const state = clients[0].state!;
		expect(state.readerId).toBe(reader.id);
		expect(state.awards![guesser.id]).toBe(2);
		expect(state.awards![reader.id]).toBe(2);
		expect(state.players.find((p) => p.id === guesser.id)!.score).toBe(2);
		expect(state.players.find((p) => p.id === reader.id)!.score).toBe(2);
		// The whole article is published once the round is over.
		expect(state.revealedArticle!.extract.length).toBeGreaterThan(100);
	});

	it('pays the bluffer alone when the guesser is fooled', async () => {
		const { clients, guesser, reader, bluffer } = await playToQuestioning(nextCode());
		send(guesser, { type: 'guess', playerId: bluffer.id });
		await waitFor(() => clients[0].state!.stage === 'reveal', 'reveal');

		const state = clients[0].state!;
		expect(state.awards).toEqual({ [bluffer.id]: 3 });
		expect(state.players.find((p) => p.id === guesser.id)!.score).toBe(0);
		expect(state.players.find((p) => p.id === reader.id)!.score).toBe(0);
		expect(state.players.find((p) => p.id === bluffer.id)!.score).toBe(3);
	});

	it('passes the chair to whoever was named, and ends after the last round', async () => {
		const { clients, guesser, bluffer } = await playToQuestioning(nextCode(), { rounds: 1 });
		expect(clients[0].state!.settings.rounds).toBe(1);
		send(guesser, { type: 'guess', playerId: bluffer.id });
		await waitFor(() => clients[0].state!.stage === 'reveal', 'reveal');

		send(clients[0], { type: 'next-round' });
		await waitFor(() => clients[0].state!.stage === 'finished', 'the end');
		expect(clients[0].state!.players.find((p) => p.id === bluffer.id)!.score).toBe(3);

		send(clients[0], { type: 'play-again' });
		await waitFor(() => clients[0].state!.stage === 'lobby', 'a fresh lobby');
		expect(clients[0].state!.players.every((p) => p.score === 0)).toBe(true);
		expect(clients[0].state!.round).toBe(0);
	});
});

/** Slows every draw from the stubbed Wikipedia, to open the windows a real one leaves. */
const setDelay = (ms: number) => fetch(`http://stub.control/?delay=${ms}`);
/** Makes every draw from the stubbed Wikipedia fail or succeed. */
const setFail = (on: boolean) => fetch(`http://stub.control/?fail=${on ? 1 : 0}`);

describe('a slow Wikipedia', () => {
	it('keeps the article a player saw when they lock in while a redraw is in flight', async () => {
		const clients = await lobby(nextCode());
		send(clients[0], { type: 'start' });
		await waitFor(() => clients[0].state!.stage === 'picking', 'picking');
		const guessees = clients.filter((c) => c.id !== clients[0].state!.guesserId);
		await waitFor(() => guessees.every((c) => !!c.own!.candidate), 'the deal');
		const [player] = guessees;
		const seen = player.own!.candidate!.title;
		const left = player.own!.rerollsLeft;

		try {
			await setDelay(800);
			send(player, { type: 'reroll' });
			await tick(100);
			send(player, { type: 'lock-in' });
			await tick(1500);
		} finally {
			await setDelay(0);
		}

		expect(player.own!.lockedIn).toBe(true);
		expect(player.own!.candidate!.title).toBe(seen);
		// The redraw that came to nothing is not charged for.
		expect(player.own!.rerollsLeft).toBe(left);
	});

	it('drops a deal that lands after the host abandoned the round', async () => {
		const clients = await lobby(nextCode());
		try {
			await setDelay(800);
			send(clients[0], { type: 'start' });
			await waitFor(() => clients[0].state!.stage === 'picking', 'picking');
			await tick(100);
			send(clients[0], { type: 'abort-round' });
			await tick(2500);
		} finally {
			await setDelay(0);
		}

		// The first deal arrives after the second began. Had it been kept, the new
		// guesser would be holding an article from the round that was thrown away.
		const guesser = clients.find((c) => c.id === clients[0].state!.guesserId)!;
		expect(guesser.own!.candidate).toBeNull();
	});

	it('drops a failed reroll after the host abandoned the round', async () => {
		const clients = await lobby(nextCode());
		send(clients[0], { type: 'start' });
		await waitFor(() => clients[0].state!.stage === 'picking', 'picking');
		const guessees = clients.filter((c) => c.id !== clients[0].state!.guesserId);
		await waitFor(() => guessees.every((c) => !!c.own!.candidate), 'initial deal');
		const [player] = guessees;

		try {
			await setDelay(200);
			await setFail(true);
			send(player, { type: 'reroll' });
			// Wait until the 8th (final) retry has been dispatched, then turn off
			// failures before aborting so the new round's deal succeeds while
			// the old reroll's in-flight 8th attempt still rejects afterward.
			await tick(1450);
			await setFail(false);
			await setDelay(0);
			send(clients[0], { type: 'abort-round' });
			await tick(400);
		} finally {
			await setDelay(0);
			await setFail(false);
		}

		expect(player.errors).toEqual([]);
		await waitFor(() => !clients[0].state!.dealing, 'new deal settled');
		const newGuessees = clients.filter((c) => c.id !== clients[0].state!.guesserId);
		for (const g of newGuessees) {
			expect(g.own!.rerollsLeft).toBe(8);
		}
	});

	it('ignores a second concurrent reroll while one is already in flight', async () => {
		const clients = await lobby(nextCode(), { rerolls: 2 });
		send(clients[0], { type: 'start' });
		await waitFor(() => clients[0].state!.stage === 'picking', 'picking');
		const guessees = clients.filter((c) => c.id !== clients[0].state!.guesserId);
		await waitFor(() => guessees.every((c) => !!c.own!.candidate), 'initial deal');
		const [player] = guessees;
		const firstTitle = player.own!.candidate!.title;

		try {
			await setDelay(300);
			send(player, { type: 'reroll' });
			send(player, { type: 'reroll' });
			await waitFor(() => player.own!.candidate!.title !== firstTitle, 'reroll');
			await tick(400);
		} finally {
			await setDelay(0);
		}

		expect(player.own!.rerollsLeft).toBe(1);
	});

	it('exposes dealing while waiting on Wikipedia and clears it once dealt', async () => {
		const clients = await lobby(nextCode());
		try {
			await setDelay(300);
			send(clients[0], { type: 'start' });
			await waitFor(() => clients[0].state!.stage === 'picking', 'picking');
			expect(clients[0].state!.dealing).toBe(true);
		} finally {
			await setDelay(0);
		}
		await waitFor(() => !clients[0].state!.dealing, 'dealing finished');
	});
});

describe('reading and round recovery edge cases', () => {
	it('advances to questioning when the last unread guessee disconnects', async () => {
		const clients = await lobby(nextCode());
		send(clients[0], { type: 'start' });
		await waitFor(() => clients[0].state!.stage === 'picking', 'picking');
		const guessees = clients.filter((c) => c.id !== clients[0].state!.guesserId);
		await waitFor(() => guessees.every((c) => !!c.own!.candidate), 'deal');
		for (const client of guessees) send(client, { type: 'lock-in' });
		await waitFor(() => clients[0].state!.stage === 'reading', 'reading');

		send(guessees[0], { type: 'done-reading' });
		await tick(50);
		expect(clients[0].state!.stage).toBe('reading');

		guessees[1].socket.close();
		await waitFor(() => clients[0].state!.stage === 'questioning', 'questioning');
	});

	it('starts reading when a locked-in guessee comes back to a table with nobody left picking', async () => {
		const code = nextCode();
		const clients = await lobby(code);
		send(clients[0], { type: 'start' });
		await waitFor(() => clients[0].state!.stage === 'picking', 'picking');
		const guesser = clients.find((c) => c.id === clients[0].state!.guesserId)!;
		const [settled, undecided] = clients.filter((c) => c !== guesser);
		await waitFor(() => !!settled.own!.candidate, 'deal');
		send(settled, { type: 'lock-in' });
		await waitFor(
			() => guesser.state!.players.find((p) => p.id === settled.id)!.lockedIn,
			'the lock-in'
		);

		settled.socket.close();
		undecided.socket.close();
		await waitFor(
			() => guesser.state!.players.filter((p) => p.connected).length === 1,
			'both guessees to leave'
		);
		expect(guesser.state!.stage).toBe('picking');

		// They have nothing left to press, so coming back has to be enough.
		await join(code, settled.id, 'Back');
		await waitFor(() => guesser.state!.stage === 'reading', 'reading');
	});

	it('ignores abort-round during reveal and rotates the guesser across players', async () => {
		const { clients, guesser, reader } = await playToQuestioning(nextCode());
		send(guesser, { type: 'guess', playerId: reader.id });
		await waitFor(() => clients[0].state!.stage === 'reveal', 'reveal');

		send(clients[0], { type: 'abort-round' });
		await tick(80);
		expect(clients[0].state!.stage).toBe('reveal');

		const code = nextCode();
		const table = await lobby(code);
		send(table[0], { type: 'start' });
		await waitFor(() => table[0].state!.stage === 'picking', 'picking');
		const first = table[0].state!.guesserId!;

		send(table[0], { type: 'abort-round' });
		await waitFor(() => table[0].state!.guesserId !== first, 'second guesser');
		const second = table[0].state!.guesserId!;

		send(table[0], { type: 'abort-round' });
		await waitFor(() => table[0].state!.guesserId !== second, 'third guesser');
		const third = table[0].state!.guesserId!;

		expect(new Set([first, second, third]).size).toBe(3);
	});
});

describe('room housekeeping and alarms', () => {
	it('does not broadcast or keep polling alarms when all players are connected', async () => {
		const code = nextCode();
		const clients = await lobby(code);
		const room = env.ROOM.getByName(code);

		await runInDurableObject(room, async (_instance, state) => {
			expect(await state.storage.getAlarm()).toBeNull();
		});

		let broadcasts = 0;
		clients[0].socket.addEventListener('message', (event) => {
			const msg = JSON.parse(String(event.data)) as ServerMessage;
			if (msg.type === 'state') broadcasts++;
		});
		await runDurableObjectAlarm(room);
		await tick(50);
		expect(broadcasts).toBe(0);
	});

	it('keeps an active room alive when one player left long ago but others left recently', async () => {
		const code = nextCode();
		const clients = await lobby(code);
		send(clients[0], { type: 'start' });
		await waitFor(() => clients[0].state!.stage === 'picking', 'picking');
		for (const client of clients) client.socket.close();
		await tick(50);

		const room = env.ROOM.getByName(code);
		const now = Date.now();
		await runInDurableObject(room, (_instance, state) => {
			state.storage.sql.exec(
				'UPDATE players SET absent_since = ? WHERE id = ?',
				now - 65 * 60_000,
				'p1'
			);
			state.storage.sql.exec(
				'UPDATE players SET absent_since = ? WHERE id = ?',
				now - 5 * 60_000,
				'p2'
			);
			state.storage.sql.exec(
				'UPDATE players SET absent_since = ? WHERE id = ?',
				now - 5 * 60_000,
				'p3'
			);
		});
		await runDurableObjectAlarm(room);

		await runInDurableObject(room, (_instance, state) => {
			const tables = state.storage.sql
				.exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '_cf_%'")
				.toArray();
			expect(tables.length).toBeGreaterThan(0);
		});

		await runInDurableObject(room, (_instance, state) => {
			state.storage.sql.exec('UPDATE players SET absent_since = ?', now - 65 * 60_000);
		});
		await runDurableObjectAlarm(room);

		await runInDurableObject(room, (_instance, state) => {
			const tables = state.storage.sql
				.exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '_cf_%'")
				.toArray();
			expect(tables).toEqual([]);
		});
	});
});

describe('a host who drops out', () => {
	it('is still host if they are back within moments', async () => {
		// On a phone, switching apps to send the invite can kill the socket.
		const code = nextCode();
		const [ada, brendan] = await lobby(code);
		ada.socket.close();
		await tick(50);
		const back = await join(code, 'p1', 'Ada');

		expect(back.state!.players.find((p) => p.isHost)?.id).toBe('p1');
		expect(brendan.state!.players.find((p) => p.isHost)?.id).toBe('p1');
	});

	it('hands the room on once they have been gone a while, whatever the stage', async () => {
		const code = nextCode();
		const [ada, brendan] = await lobby(code);
		send(ada, { type: 'start' });
		await waitFor(() => brendan.state!.stage === 'picking', 'picking');

		ada.socket.close();
		await tick(50);
		// Not yet: they may only have switched apps.
		expect(brendan.state!.players.find((p) => p.isHost)?.id).toBe('p1');

		const room = env.ROOM.getByName(code);
		await runInDurableObject(room, (_instance, state) => {
			state.storage.sql.exec(
				'UPDATE players SET absent_since = ? WHERE id = ?',
				Date.now() - 11_000,
				'p1'
			);
		});
		await runDurableObjectAlarm(room);

		await waitFor(
			() => brendan.state!.players.find((p) => p.isHost)?.id === 'p2',
			'the room to pass to the next player'
		);
	});
});

describe('asking whether a room is in use', () => {
	it('answers for a room with somebody in it, and leaves it alone', async () => {
		const code = nextCode();
		const ada = await join(code, 'p1', 'Ada');
		expect(await env.ROOM.getByName(code).isOccupied()).toBe(true);
		expect(ada.state!.players).toHaveLength(1);
	});

	it('does not leave an empty room behind for every code anyone asks about', async () => {
		// Asking starts the object, and starting it creates its tables. Nothing
		// else would ever erase them, because only the sweep does that and only a
		// connection schedules the sweep.
		const room = env.ROOM.getByName(nextCode());
		expect(await room.isOccupied()).toBe(false);
		await runInDurableObject(room, async (_instance, state) => {
			expect(await state.storage.getAlarm()).not.toBeNull();
		});

		expect(await runDurableObjectAlarm(room)).toBe(true);
		await runInDurableObject(room, (_instance, state) => {
			const tables = state.storage.sql
				.exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '_cf_%'")
				.toArray();
			expect(tables).toEqual([]);
		});
	});

	it('still seats a host who arrives after an empty room was swept', async () => {
		// Hosting asks first and connects after, so a slow host can arrive at an
		// object whose storage the sweep has just erased.
		const code = nextCode();
		const room = env.ROOM.getByName(code);
		expect(await room.isOccupied()).toBe(false);
		await runDurableObjectAlarm(room);

		// Calling describe() after a sweep must still migrate cleanly.
		const empty = await room.describe();
		expect(empty.players).toEqual([]);

		const ada = await join(code, 'p1', 'Ada');
		expect(ada.errors).toEqual([]);
		expect(ada.state!.players.map((p) => p.name)).toEqual(['Ada']);
	});
});
