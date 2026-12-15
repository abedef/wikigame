<script lang="ts">
	import { t } from '$lib/i18n';
	import type { GameConnection } from '$lib/game-connection.svelte';

	let { connection, pickable = false }: { connection: GameConnection; pickable?: boolean } =
		$props();

	const text = t();
	const room = $derived(connection.state);

	let pendingPick = $state<string | null>(null);
	let pickTimer: ReturnType<typeof setTimeout> | undefined;

	function choosePlayer(playerId: string) {
		clearTimeout(pickTimer);
		if (pendingPick !== playerId) {
			pendingPick = playerId;
			pickTimer = setTimeout(() => (pendingPick = null), 4000);
			return;
		}
		pendingPick = null;
		connection.send({ type: 'guess', playerId });
	}

	$effect(() => {
		void pickable;
		void room?.stage;
		pendingPick = null;
		clearTimeout(pickTimer);
	});
	$effect(() => () => clearTimeout(pickTimer));
</script>

<!-- The tests address this list directly; the page has other lists on it,
     including one inside the help dialog that is present even when closed. -->
<ul data-testid="players" class="grid gap-2">
	{#each room?.players ?? [] as player (player.id)}
		{@const isGuesser = player.id === room?.guesserId}
		{@const isReader = player.id === room?.readerId}
		{@const award = room?.awards?.[player.id]}
		<!-- min-w-0: a grid item will not shrink below its content otherwise,
		     so a long name would widen the row instead of being truncated. -->
		<li class="min-w-0">
			{#snippet rowContent()}
				<span class="flex min-w-0 items-center gap-2">
					<span class="truncate font-semibold">{player.name}</span>
					<!-- Roles are set like the template the game is named after rather than as
					     filled badges: narrower, so the name keeps the room, and of a piece
					     with the [copy invite link] treatment elsewhere. shrink-0 keeps them
					     whole so it is the name that truncates. -->
					{#if player.id === connection.you}
						<span class="text-muted shrink-0 text-sm">{text.players.you}</span>
					{/if}
					{#if isGuesser}
						<span class="text-accent shrink-0 text-xs font-semibold">{text.players.guesser}</span>
					{:else if isReader}
						<span class="text-accent shrink-0 text-xs font-semibold">{text.players.reader}</span>
					{/if}
					{#if player.isHost}
						<span class="text-muted shrink-0 text-xs">{text.players.host}</span>
					{/if}
				</span>

				<span class="flex shrink-0 items-center gap-3">
					{#if pickable && !isGuesser}
						<span class="text-accent text-sm font-semibold">
							{pendingPick === player.id ? text.players.confirmPick : text.players.pick}
						</span>
					{/if}
					{#if award}
						<span class="text-accent text-sm font-bold">+{award}</span>
					{/if}
					{#if !player.connected}
						<span class="text-muted text-sm">{text.players.disconnected}</span>
					{:else if room?.stage === 'lobby'}
						<span class="text-sm {player.ready ? 'text-accent font-semibold' : 'text-muted'}">
							{player.ready ? text.players.ready : text.players.notReady}
						</span>
					{:else if room?.stage === 'reading' && !isGuesser}
						<span class="text-sm {player.doneReading ? 'text-accent font-semibold' : 'text-muted'}">
							{player.doneReading ? text.players.doneReading : text.players.reading}
						</span>
					{:else if room?.stage === 'picking' && !isGuesser}
						<span class="text-sm {player.lockedIn ? 'text-accent font-semibold' : 'text-muted'}">
							{player.lockedIn ? text.players.lockedIn : text.players.choosing}
						</span>
					{:else}
						<span class="text-sm font-bold">{player.score}</span>
					{/if}
				</span>
			{/snippet}

			{#if pickable && !isGuesser}
				<button
					type="button"
					onclick={() => choosePlayer(player.id)}
					class="hover:border-accent active:bg-accent/10 flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition
						{player.connected ? '' : 'opacity-70'}
						{isReader || pendingPick === player.id ? 'border-accent' : 'border-accent/50'}"
				>
					{@render rowContent()}
				</button>
			{:else}
				<div
					class="flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left
						{player.connected ? '' : 'opacity-70'}
						{isReader ? 'border-accent' : 'border-line'}"
				>
					{@render rowContent()}
				</div>
			{/if}
		</li>
	{/each}
</ul>
