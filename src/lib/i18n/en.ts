/**
 * English, and the shape every other locale is checked against.
 *
 * Anything a player reads lives here, so phrasing can be changed in one place
 * without going near a component. Values that vary are functions rather than
 * templates with placeholders: a translator needs to reorder the sentence, not
 * just fill in its blanks, and a function lets them.
 */

import { MAX_PLAYERS, MIN_PLAYERS, SCORING, type ErrorCode, type Stage } from '../protocol';

const plural = new Intl.PluralRules('en');
const list = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

/**
 * Keyed by the ErrorCode the game server sends. The server also sends English
 * prose alongside the code; this is what gets shown, so that text is only ever
 * a fallback for a code added here later than it was sent.
 */
const errors: Record<ErrorCode, string> = {
	'bad-token': 'Session expired. Reload the page to reconnect.',
	'room-full': 'This room is full.',
	'game-in-progress': 'This game has already started. Try again when it returns to the lobby.',
	'not-host': 'Only the host can do that.',
	'not-guesser': 'Only the guesser can pick a player.',
	'not-enough-players': `At least ${MIN_PLAYERS} players are needed to start.`,
	'not-everyone-ready': 'Everyone must be ready before starting.',
	'no-rerolls-left': 'No redraws remaining.',
	'wikipedia-unavailable': 'Could not load an article from Wikipedia. Try again.',
	'bad-request': 'Invalid request.',
	'server-error': 'Server error. Try again.'
};

export const en = {
	/** The name is a proper noun and deliberately not translated. */
	brand: '[citation needed]',

	meta: {
		tagline: 'A bluffing game played with random Wikipedia articles.',
		subtitle: `${MIN_PLAYERS}–${MAX_PLAYERS} players · Play in person or on voice chat`,
		description: `A multiplayer Wikipedia bluffing game for ${MIN_PLAYERS}–${MAX_PLAYERS} players. Read a random article, bluff your friends, and spot who actually read it.`,
		homeTitle: '[citation needed] | Wikipedia bluffing game',
		plainName: 'Citation Needed',
		imageAlt: '[citation needed]: a bluffing game played with random Wikipedia articles',
		ogLocale: 'en_US',
		inviteTitle: "You're invited to [citation needed]",
		inviteDescription: (code: string) =>
			`Join room ${code} in [citation needed], a multiplayer Wikipedia bluffing game.`,
		roomTitle: (code: string) => `Room ${code} | [citation needed]`,
		disclaimer:
			'Not affiliated with or endorsed by the Wikimedia Foundation. Wikipedia is a registered trademark of the Wikimedia Foundation.'
	},

	landing: {
		youAre: 'Playing as',
		change: 'Change',
		yourName: 'Your name',
		save: 'Save',
		haveCode: 'Join a room',
		host: 'Create a room',
		or: 'or',
		roomCode: 'Room code',
		join: 'Join',
		nameTooShort: 'Enter a name.',
		badCode: 'Room codes are 4 letters or numbers.',
		noSuchRoom: (code: string) => `Room ${code} wasn't found. Check the code and try again.`,
		serverSilent: 'Could not reach the game server. Try again.'
	},

	howItWorks: {
		heading: 'How to play',
		scoringHeading: 'Scoring',
		steps: [
			{
				title: 'Pick an article',
				body: 'Each round, one player is the guesser. Everyone else gets a random Wikipedia article and can redraw if they want a different one.'
			},
			{
				title: 'Read in secret',
				body: 'Once everyone locks in, players get a short timer to read their own article before questioning starts.'
			},
			{
				title: 'Bluff or prove it',
				body: "One player's article becomes the topic. Only they read it. Everyone else has to fake it while the guesser asks questions and picks who they believe."
			}
		]
	},

	room: {
		label: 'Room',
		withCode: (code: string) => `Room ${code}`,
		roundOf: (round: number, total: number) => `Round ${round} of ${total}`,
		cantJoin: (code: string) => `Can't join room ${code}`,
		connectingTo: (code: string) => `Connecting to room ${code}…`,
		back: 'Back to home',
		reconnecting: 'Connection lost. Reconnecting…',
		connecting: 'Connecting…',
		copyInvite: '[copy link]',
		inviteCopied: '[copied]',
		shareInvite: '[share link]',
		abandon: 'Restart round',
		abandonConfirm: 'Tap again to restart',
		helpTitle: 'How to play',
		helpNow: 'Right now',
		helpRules: 'Rules',
		helpScoring: 'Scoring',
		helpClose: 'Close',
		// Typed by Stage, so a stage added to the protocol is a compile error in
		// every locale until somebody gives it a name. The table renders whatever
		// this holds, for both the website and the activity.
		stage: {
			lobby: 'Lobby',
			picking: 'Choosing articles',
			reading: 'Reading',
			questioning: 'Questioning',
			reveal: 'Reveal',
			finished: 'Final scores'
		} satisfies Record<Stage, string>
	},

	lobby: {
		changeName: 'Change name',
		rounds: 'Rounds',
		roundsHint: 'Total rounds in the game',
		redraws: 'Redraws',
		redrawsHint: 'Article skips per player each round',
		readingTime: 'Reading time',
		readingTimeHint: 'Seconds to read each round',
		summary: (rounds: number, redraws: number, seconds: number) =>
			`${rounds} ${plural.select(rounds) === 'one' ? 'round' : 'rounds'} · ${redraws} ${plural.select(redraws) === 'one' ? 'redraw' : 'redraws'} · ${seconds}s to read`,
		ready: 'Ready',
		notReady: 'Not ready',
		start: 'Start game',
		// English's plural rule is trivial, but going through Intl.PluralRules is
		// the pattern a locale with more than two forms will need.
		waitingForPlayers: (n: number) =>
			plural.select(n) === 'one'
				? 'Need 1 more player to start.'
				: `Need ${n} more players to start.`,
		waitingForReady: 'Waiting for everyone to be ready.',
		readyWhenYouAre: 'Mark yourself ready to start.',
		waitingForHost: 'Waiting for the host to start.'
	},

	picking: {
		guesserLead: "You're the guesser this round.",
		guesserBody: "Everyone else is choosing an article. One of theirs will be the round's topic.",
		settled: (settled: number, total: number) =>
			settled === total
				? 'Everyone is locked in.'
				: plural.select(total - settled) === 'one'
					? 'Waiting on 1 player.'
					: `Waiting on ${total - settled} players.`,
		everyoneAway: 'Everyone else is away. The round will continue when someone comes back.',
		lockedIn: 'Article locked in',
		waitingOthers: (settled: number, total: number) =>
			settled === total ? 'Everyone is locked in.' : `${settled} of ${total} players locked in.`,
		hint: 'Choose an article you can talk about, or redraw for a new one.',
		redraw: (left: number) => `Redraw (${left} left)`,
		noRedraws: 'No redraws left',
		lockThisIn: 'Lock in',
		drawing: 'Loading article…',
		slowDealHost: 'Wikipedia is taking a while. You can restart the round below.',
		slowDeal: (host: string) => `Wikipedia is taking a while. ${host} can restart the round.`
	},

	reading: {
		label: 'Time left',
		secondsLeft: (seconds: number) => `${seconds}s`,
		yoursLead: 'Your article',
		yoursBody: 'Memorize what you can. This might be the article everyone is questioned on.',
		openFull: 'Show full article',
		closeFull: 'Hide full article',
		doneReading: 'Done reading',
		waitingOthers: (stillReading: number) =>
			stillReading === 0
				? 'Waiting for other players.'
				: plural.select(stillReading) === 'one'
					? 'Waiting on 1 player.'
					: `Waiting on ${stillReading} players.`,
		guesserLead: "You're the guesser this round.",
		guesserBody: "Other players are reading their articles. Once time is up, you'll see the topic."
	},

	questioning: {
		guesserLead: 'Find the real reader',
		guesserBody:
			'Only one player read this article. Everyone else is bluffing. Ask questions, then select who you think read it.',
		readerLead: 'You read this article',
		readerBody: 'Convince the guesser it was yours without giving too much away to the bluffers.',
		blufferLead: "You're bluffing",
		blufferBody: 'You read a different article. Convince the guesser this one was yours.',
		waitingFor: (name: string) => `Waiting for ${name} to pick.`,
		guesserAway: (name: string) =>
			`${name} disconnected. The host can restart the round if they don't return.`,
		guesserAwayHost: (name: string) =>
			`${name} disconnected. You can restart the round below if they don't return.`
	},

	reveal: {
		found: (guesser: string) => `${guesser} guessed right`,
		missed: (named: string, guesser: string) => `${named} fooled ${guesser}`,
		foundBody: (reader: string) =>
			`${reader} read the article. +${SCORING.guesserCorrect} points each.`,
		missedBody: (named: string, reader: string) =>
			`${reader} actually read it. +${SCORING.bluffSucceeded} points to ${named}.`,
		nextRound: (round: number) => `Start round ${round}`,
		seeFinalScores: 'View final scores',
		takesChair: (name: string) => `${name} guesses next.`,
		waitingForHost: (name: string) => `${name} guesses next. Waiting for the host.`,
		waitingForFinal: 'Final round complete. Waiting for the host.'
	},

	scoring: [
		`Guesser picks the real reader: +${SCORING.guesserCorrect} points each.`,
		`Guesser picks a bluffer: +${SCORING.bluffSucceeded} points to the bluffer.`,
		'Whoever gets picked is the guesser next round.'
	],

	finished: {
		wins: (name: string) => `${name} wins`,
		tie: (names: string[]) => `${list.format(names)} tie`,
		playAgain: 'Play again',
		waitingForHost: 'Waiting for the host to start another game.'
	},

	players: {
		heading: (n: number) => `Players (${n})`,
		away: (n: number) => `${n} away`,
		you: '(you)',
		guesser: '[guesser]',
		reader: '[reader]',
		host: '[host]',
		disconnected: 'Away',
		ready: 'Ready',
		notReady: 'Not ready',
		choosing: 'Choosing',
		lockedIn: 'Locked in',
		pick: '[pick]',
		confirmPick: '[confirm?]',
		reading: 'Reading',
		doneReading: 'Done'
	},

	errorPage: {
		title: (heading: string) => `${heading} | [citation needed]`,
		notFoundHeading: 'Page not found',
		notFoundBody: "This page doesn't exist.",
		notARoom: 'Invalid room code. Codes are 4 letters or numbers.',
		otherHeading: 'Something went wrong',
		otherBody: 'Something went wrong while loading this page. Try again.'
	},

	discord: {
		noClientId: 'Discord client ID is not configured.',
		authFailed: 'Could not sign in with Discord. Try relaunching the activity.',
		couldNotStart: 'Could not start the activity. Close it and try again.',
		tryAgain: 'Try again'
	},

	errors
};

/** Every other locale is checked against the shape of English. */
export type Messages = typeof en;
