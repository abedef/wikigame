import { dev } from '$app/environment';
import { env as publicEnv } from '$env/dynamic/public';
import { isSecureRequest, loadSession } from '$lib/server/session';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ cookies, locals, url }) => {
	const session = await loadSession(cookies, isSecureRequest(url));
	const needsClientToken = dev || Boolean(publicEnv.PUBLIC_GAME_SERVER?.trim());
	return {
		session: {
			playerId: session.playerId,
			name: session.name,
			token: needsClientToken ? session.token : null
		},
		locale: locals.locale
	};
};
