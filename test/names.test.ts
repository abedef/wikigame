import { describe, expect, it } from 'vitest';
import { cleanName, randomName } from '../src/lib/names';
import { MAX_NAME_LENGTH } from '../src/lib/protocol';

/** Built from char codes so this file stays plain ASCII. */
const ESCAPE = String.fromCharCode(27);
const NEWLINE = String.fromCharCode(10);
const C1_NEL = String.fromCharCode(0x85);
const E_ACUTE = String.fromCharCode(233);
const GRIN = String.fromCodePoint(0x1f600);
const WOMAN = String.fromCodePoint(0x1f469);
const LAPTOP = String.fromCodePoint(0x1f4bb);
const ZWJ = String.fromCharCode(0x200d);
const COMBINING_ACUTE = String.fromCharCode(0x0301);
const ZWSP = String.fromCharCode(0x200b);
const RIGHT_TO_LEFT_OVERRIDE = String.fromCharCode(0x202e);
/** Letters and symbols by category that nonetheless draw nothing. */
const BLANKS = [0x115f, 0x1160, 0x3164, 0xffa0, 0x2800, 0x180e, 0x034f, 0x00ad].map((code) =>
	String.fromCharCode(code)
);

describe('names', () => {
	it('generates something readable', () => {
		expect(randomName()).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
	});

	it('keeps ordinary names as they are', () => {
		expect(cleanName('Ada')).toBe('Ada');
		expect(cleanName('Jean-Luc')).toBe('Jean-Luc');
		expect(cleanName(`Jos${E_ACUTE}`)).toBe(`Jos${E_ACUTE}`);
	});

	it('tidies whitespace', () => {
		expect(cleanName('  Ada   Lovelace  ')).toBe('Ada Lovelace');
	});

	it('strips control characters that would break the layout', () => {
		// A terminal escape sequence, or a newline smuggled into a player list.
		expect(cleanName(`Ada${ESCAPE}[31m`)).toBe('Ada[31m');
		expect(cleanName(`one${NEWLINE}two`)).toBe('onetwo');
	});

	it('caps the length', () => {
		expect(cleanName('x'.repeat(200))).toHaveLength(MAX_NAME_LENGTH);
	});

	it('rejects names with nothing in them', () => {
		expect(cleanName('')).toBeNull();
		expect(cleanName('   ')).toBeNull();
		expect(cleanName(ESCAPE)).toBeNull();
	});

	it('caps the length without cutting a character in half', () => {
		// slice() counts UTF-16 units, and would leave half an emoji at the end.
		// Compared as a boolean because a lone surrogate in a failure message
		// breaks the test runner's own reporting.
		const expected = 'a'.repeat(MAX_NAME_LENGTH - 1) + GRIN;
		const name = cleanName('a'.repeat(MAX_NAME_LENGTH - 1) + GRIN + GRIN);
		expect(name?.length).toBe(expected.length);
		expect(name === expected).toBe(true);
	});

	it('drops characters that reorder or hide the text around them', () => {
		// A name that flips the rest of a player row backwards.
		expect(cleanName(`${RIGHT_TO_LEFT_OVERRIDE}evil`)).toBe('evil');
		// And one made of nothing a person can see.
		expect(cleanName(ZWSP + ZWSP)).toBeNull();
	});

	it('rejects a name made of blank letters', () => {
		// The Hangul fillers count as letters and the blank Braille cell as a
		// symbol, so they pass for something visible unless they are named.
		for (const blank of BLANKS) {
			expect(cleanName(blank + blank), `U+${blank.charCodeAt(0).toString(16)}`).toBeNull();
		}
		expect(cleanName(BLANKS.join(''))).toBeNull();
		expect(cleanName(`${BLANKS[2]}Ada`)).toBe('Ada');
	});

	it('keeps emoji that are joined together', () => {
		const coder = `${WOMAN}${ZWJ}${LAPTOP} Ada`;
		expect(cleanName(coder)).toBe(coder);
	});

	it('keeps a multi-codepoint ZWJ emoji whole at the length boundary', () => {
		const coder = `${WOMAN}${ZWJ}${LAPTOP}`;
		const name = cleanName('a'.repeat(MAX_NAME_LENGTH - 1) + coder + coder);
		expect(name === 'a'.repeat(MAX_NAME_LENGTH - 1) + coder).toBe(true);
	});

	it('rejects invisible prefixes that precede a letter past the length cap', () => {
		expect(cleanName(ZWJ.repeat(MAX_NAME_LENGTH))).toBeNull();
		expect(cleanName(COMBINING_ACUTE.repeat(MAX_NAME_LENGTH))).toBeNull();
		expect(cleanName(`${ZWJ}a${ZWJ}`)).toBe('a');
		expect(cleanName(`${COMBINING_ACUTE.repeat(MAX_NAME_LENGTH)}a`)).toBe('a');
	});

	it('strips C1 control characters', () => {
		expect(cleanName(`Ada${C1_NEL}Lovelace`)).toBe('AdaLovelace');
		expect(cleanName(C1_NEL)).toBeNull();
	});
});
