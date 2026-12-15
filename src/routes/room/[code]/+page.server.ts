import { LOCALES } from '$lib/i18n';
import { normaliseRoomCode } from '$lib/room-code';
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, locals }) => {
	const code = normaliseRoomCode(params.code);
	if (!code) error(404, { message: LOCALES[locals.locale].errorPage.notARoom, code: 'not-a-room' });
	// Codes are spoken aloud and typed in any case; settle on one spelling so
	// everyone in the room shares a URL.
	if (code !== params.code) redirect(307, `/room/${code}`);

	return { code };
};
