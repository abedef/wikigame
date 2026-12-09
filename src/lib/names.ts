import { MAX_NAME_LENGTH } from './protocol';

const ADJECTIVES = [
	'Brazen',
	'Candid',
	'Crafty',
	'Dubious',
	'Earnest',
	'Fibbing',
	'Gilded',
	'Hasty',
	'Idle',
	'Jolly',
	'Keen',
	'Lofty',
	'Murky',
	'Nimble',
	'Odd',
	'Plucky',
	'Quiet',
	'Rash',
	'Shifty',
	'Tall',
	'Unruly',
	'Vague',
	'Wily',
	'Zealous'
];

const NOUNS = [
	'Badger',
	'Cardinal',
	'Ferret',
	'Gannet',
	'Heron',
	'Ibex',
	'Jackal',
	'Kestrel',
	'Lemur',
	'Marten',
	'Newt',
	'Otter',
	'Pelican',
	'Quail',
	'Raven',
	'Stoat',
	'Tapir',
	'Vole',
	'Walrus',
	'Yak'
];

/** A readable stand-in so nobody has to pick a name before they can play. */
export function randomName(): string {
	const [a, b] = crypto.getRandomValues(new Uint32Array(2));
	return `${ADJECTIVES[a % ADJECTIVES.length]} ${NOUNS[b % NOUNS.length]}`;
}

function isPrintable(character: string): boolean {
	const code = character.codePointAt(0) ?? 0;
	// Strip C0 controls and DEL. Tabs and newlines go too: a name is one line.
	return code > 0x1f && code !== 0x7f;
}

/**
 * Characters that are invisible or that reorder the text around them: zero
 * width spaces, direction marks and overrides, the byte-order mark, the soft
 * hyphen and the combining grapheme joiner, and the blanks that Unicode files
 * as letters or symbols (the Hangul fillers and the empty Braille cell), which
 * would otherwise pass for something visible. In a player list they let a
 * name hide, or turn the rest of its row backwards. The zero-width joiner is
 * not among them, because it is what holds a combined emoji together. The
 * grapheme joiner sits outside the brackets because it combines with
 * whatever precedes it, and a character class cannot hold it cleanly.
 */
const INVISIBLE =
	/[\u00ad\u115f\u1160\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\u2800\u3164\ufeff\uffa0]|\u034f/g;

/**
 * Names are shown to other players, so drop control characters and invisible
 * ones, collapse whitespace, and cap the length. Returns null if nothing anyone
 * could see is left.
 */
export function cleanName(input: string): string | null {
	const name = Array.from(input.replace(INVISIBLE, ''))
		.filter(isPrintable)
		.join('')
		.replace(/\s+/g, ' ')
		.trim();
	if (!/[\p{L}\p{N}\p{S}\p{P}]/u.test(name)) return null;
	// Counted in characters rather than UTF-16 units, so the cap never leaves
	// half an emoji on the end.
	return Array.from(name).slice(0, MAX_NAME_LENGTH).join('').trim();
}
