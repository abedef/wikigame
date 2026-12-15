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
	'bad-token': 'That sign-in is not valid. Reload the page.',
	'room-full': 'That room is full.',
	'game-in-progress': "That game is already under way. Try again once it's back in the lobby.",
	'not-host': 'Only the host can do that.',
	'not-guesser': 'Only the guesser can pick.',
	'not-enough-players': `You need at least ${MIN_PLAYERS} players to start.`,
	'not-everyone-ready': 'Everyone has to be ready first.',
	'no-rerolls-left': 'You have used all your redraws.',
	'wikipedia-unavailable': 'Wikipedia is not answering. Try again in a moment.',
	'bad-request': 'That did not make sense to the game server.',
	'server-error': 'Something went wrong on the game server.'
};

export const en = {
	/** The name is a proper noun and deliberately not translated. */
	brand: '[citation needed]',

	meta: {
		tagline: 'A social deduction game played with whatever Wikipedia throws at you.',
		// Says what you need before you can play, what you will be doing, and how
		// long it takes to learn, and lands the marker on the last of those, which
		// is the one worth doubting.
		needsBefore:
			"Grab two or more friends and a way to talk to each other. Your goal is to convince everyone you've read a random Wikipedia article you may never have heard of in your life, so I hope you've got a good poker face. You'll pick the game up in about a",
		needsLastWord: 'minute.',
		// Opens with the tagline, so the card and the page say the same thing, then
		// carries the facts a searcher filters on (how many can play, and that
		// there is nothing to install), and ends on the question the page does not
		// ask: read with nothing around it, this has to give a stranger a reason
		// to click rather than only a description.
		description: `A social deduction game played with whatever Wikipedia throws at you. For ${MIN_PLAYERS}–${MAX_PLAYERS} players, nothing to install. Can you bluff better than everyone else?`,
		// The tab and the search result. The brand alone says nothing to someone
		// who has not heard of it.
		homeTitle: '[citation needed] — a Wikipedia bluffing party game',
		// For anywhere the brackets would read as markup rather than a name.
		plainName: 'Citation Needed',
		// What og.png says, for anyone who cannot see it.
		imageAlt: '[citation needed]: a bluffing game played with random Wikipedia articles',
		// Open Graph wants a language and a territory, not a bare language code.
		ogLocale: 'en_US',
		// The card an invite link unfurls into in a group chat.
		inviteTitle: "You're invited to a game of [citation needed]",
		inviteDescription: (code: string) =>
			`An invitation to room ${code}. A social deduction game played with whatever Wikipedia throws at you. Open the link to join; there is nothing to install.`,
		roomTitle: (code: string) => `Room ${code} — [citation needed]`,
		disclaimer:
			'Not affiliated with or endorsed by the Wikimedia Foundation. Wikipedia is a registered trademark of the Wikimedia Foundation.'
	},

	landing: {
		// Under the buttons, "You are X" is a non-sequitur; saying what the name is
		// for explains why it is on the page at all.
		youAre: "You'll join as",
		change: 'Change',
		yourName: 'Your name',
		save: 'Save',
		haveCode: 'Got a room code?',
		host: 'Host a new game',
		or: 'or',
		roomCode: 'Room code',
		join: 'Join',
		nameTooShort: 'Names need at least one character.',
		badCode: 'Room codes are four letters and numbers.',
		noSuchRoom: (code: string) =>
			`Nobody is in room ${code}. Check the code with whoever is hosting.`,
		serverSilent: 'The game server is not answering. Try again in a moment.'
	},

	howItWorks: {
		heading: 'How does it work?',
		steps: [
			{
				title: 'Everyone gets an article',
				body: "You'll each get a random Wikipedia article. Don't like yours? Redraw it. Pick something you reckon you could talk about."
			},
			{
				title: 'Everyone reads',
				body: 'Once everyone has locked one in, you all get a minute alone with your own article. Become the expert on yours. You should be able to answer anything you get asked about it.'
			},
			{
				title: 'One becomes the topic',
				body: "One of your articles is selected as the topic of the round. If it's yours, great, you actually read it. If it isn't, doesn't matter — you'll need to convince the guesser you know all about it all the same. Invent oddly specific details nobody can check, say them like you're bored of knowing them, and you might just get away with it. You know your friends. You know what they'll fall for."
			}
		],
		kicker:
			"Getting picked is how you score, so your job is to convince the guesser it was you. What that's worth depends on whether you actually read it. If they pick you and you did, you and the guesser take 2 points each. If they pick you and you were bluffing, you take 3, all to yourself. Whoever got picked is the guesser next round."
	},

	room: {
		label: 'Room',
		withCode: (code: string) => `Room ${code}`,
		roundOf: (round: number, total: number) => `Round ${round} of ${total}`,
		cantJoin: (code: string) => `Can't join room ${code}`,
		connectingTo: (code: string) => `Connecting to room ${code}…`,
		back: 'Back to the start',
		reconnecting: 'Connection lost — reconnecting…',
		connecting: 'Connecting…',
		copyInvite: '[copy invite link]',
		inviteCopied: '[link copied]',
		shareInvite: '[share invite link]',
		abandon: 'Abandon this round and deal again',
		abandonConfirm: 'Press again to abandon this round',
		helpTitle: 'What am I meant to be doing?',
		helpNow: 'Right now',
		helpRules: 'The game',
		helpScoring: 'Points',
		helpClose: 'Got it',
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
		changeName: 'Change your name',
		rounds: 'Rounds',
		roundsHint: 'How many rounds you play.',
		redraws: 'Redraws',
		redrawsHint: 'How many articles each player can throw back.',
		readingTime: 'Reading time',
		readingTimeHint: 'How long everyone gets with their article.',
		summary: (rounds: number, redraws: number, seconds: number) =>
			`${rounds} rounds · ${redraws} redraws · ${seconds}s to read`,
		ready: "I'm ready",
		notReady: "I'm not ready",
		start: 'Start the game',
		// English's plural rule is trivial, but going through Intl.PluralRules is
		// the pattern a locale with more than two forms will need.
		waitingForPlayers: (n: number) =>
			plural.select(n) === 'one'
				? 'One more player and you can start.'
				: `${n} more players and you can start.`,
		waitingForReady: 'Waiting for everyone to be ready.',
		readyWhenYouAre: 'Press "I\'m ready" when you are.',
		waitingForHost: 'Waiting for the host to start.'
	},

	picking: {
		guesserLead: "You're the guesser this round.",
		guesserBody:
			"Everyone else is picking an article. One of them will be the one you ask about, but they don't know which yet, so they all have to read theirs properly.",
		settled: (settled: number, total: number) =>
			settled === total
				? 'Everyone has picked. Here we go.'
				: plural.select(total - settled) === 'one'
					? 'One of them is still picking.'
					: `${total - settled} of them are still picking.`,
		lockedIn: 'Locked in!',
		waitingOthers: (settled: number, total: number) =>
			settled === total
				? 'Everyone has picked. Here we go.'
				: `${settled} of ${total} have picked. Hang on.`,
		hint: "Pick something you could talk about for a minute. Once everyone has locked one in you'll all get to read properly, and this might be the one everyone gets quizzed on.",
		redraw: (left: number) => `Redraw (${left} left)`,
		noRedraws: 'No redraws left',
		lockThisIn: 'Lock this in',
		drawing: 'Getting you an article…',
		// Shown once the deal has taken long enough that something is wrong. The
		// error itself is cleared by the next state message, so this is what
		// stays on screen and says how to get out.
		slowDealHost:
			'Wikipedia is slow to answer. If nothing turns up, abandon the round below to deal again.',
		slowDeal: (host: string) =>
			`Wikipedia is slow to answer. If nothing turns up, ${host} can abandon the round and deal again.`
	},

	reading: {
		// Beside the countdown, which stays pinned once the heading has scrolled away.
		label: 'Time left',
		secondsLeft: (seconds: number) => `${seconds}s`,
		yoursLead: "Here's your article. Read it!",
		yoursBody:
			"This might be the one everyone gets asked about. You won't know until the questions start, so make it count.",
		openFull: 'Read the full article',
		closeFull: 'Close the article',
		doneReading: "I'm done reading",
		waitingOthers: (stillReading: number) =>
			stillReading === 0
				? 'Waiting for the others.'
				: plural.select(stillReading) === 'one'
					? 'Nice. Waiting on one more.'
					: `Nice. Waiting on ${stillReading} more.`,
		guesserLead: 'Sit tight.',
		guesserBody:
			"Everyone else is reading their own article. In a moment one of them comes up, and that's the one you get to ask about."
	},

	questioning: {
		guesserLead: 'Ask them anything you like.',
		guesserBody:
			'Only one of them actually read this article. The rest read something completely different. Ask around until you think you know who really read it, then pick them.',
		answerLead: 'Time to answer.',
		readerBody:
			'Lucky you, this is the one you read! Convince the guesser it was you and you both score. Careful though, everyone else is listening and will happily repeat whatever you say.',
		blufferBody:
			'You read a completely different article. Bad luck! Convince the guesser it was you who read this one anyway. Fool them and you get the points.',
		waitingFor: (name: string) => `${name} is deciding.`,
		guesserAway: (name: string) =>
			`${name} is away. If they don't come back, the host can abandon this round and deal again.`,
		guesserAwayHost: (name: string) =>
			`${name} is away. If they don't come back, abandon the round below to deal again.`
	},

	reveal: {
		found: (guesser: string) => `${guesser} got it!`,
		missed: (named: string) => `${named} had them fooled!`,
		foundBody: (reader: string) => `${reader} really did read it, and they both score.`,
		missedBody: (named: string, reader: string) =>
			`${reader} was the one who actually read it. ${SCORING.bluffSucceeded} points to ${named}.`,
		nextRound: (round: number) => `Start round ${round}`,
		seeFinalScores: 'See the final scores',
		takesChair: (name: string) => `${name} is the guesser next.`,
		waitingForHost: (name: string) => `${name} is the guesser next. Waiting for the host.`,
		waitingForFinal: 'That was the last round. Waiting for the host.'
	},

	scoring: [
		'The guesser picks the person who really read it: they both get 2 points.',
		'The guesser picks someone who was bluffing: that bluffer gets 3 points.',
		'Whoever got picked is the guesser for the next round.'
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
		title: (heading: string) => `${heading} — [citation needed]`,
		notFoundHeading: 'Page not found',
		notFoundBody:
			"There's nothing at this address. If someone gave you a room code, type it in on the front page.",
		notARoom: 'That is not a room code. Room codes are four letters and numbers.',
		otherHeading: 'Something went wrong',
		otherBody: 'This page could not be loaded. Try again in a moment.'
	},

	discord: {
		noClientId: 'This build has no Discord client id, so the activity cannot start.',
		authFailed: 'Discord would not confirm who you are. Try relaunching the activity.',
		couldNotStart: 'The activity could not start. Close it and launch it again.',
		tryAgain: 'Try again'
	},

	errors
};

/** Every other locale is checked against the shape of English. */
export type Messages = typeof en;
