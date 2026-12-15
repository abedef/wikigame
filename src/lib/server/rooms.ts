import { createRoomCode } from '../room-code';

/**
 * The part of the ROOM durable object namespace this needs, written structurally
 * so the file can be imported by the SvelteKit server as well as by the worker.
 * A full `DurableObjectNamespace<Room>` satisfies it.
 */
export type RoomNamespace = {
	getByName(name: string): { isOccupied(): Promise<boolean> };
};

/**
 * Find a room code nobody is using.
 *
 * The room itself is not created here; it comes into being when its host
 * connects. A code that nobody ends up using is swept away shortly after.
 */
export async function reserveRoomCode(rooms: RoomNamespace, attempts = 5): Promise<string | null> {
	for (let attempt = 0; attempt < attempts; attempt++) {
		const code = createRoomCode();
		if (!(await rooms.getByName(code).isOccupied())) return code;
	}
	return null;
}
