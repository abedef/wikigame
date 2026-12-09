<script lang="ts">
	import { tick } from 'svelte';
	import { t } from '$lib/i18n';
	import Button from '$lib/Button.svelte';
	import type { GameConnection } from '$lib/game-connection.svelte';
	import { MAX_NAME_LENGTH, MIN_PLAYERS, SETTING_LIMITS, type RoomSettings } from '$lib/protocol';

	let { connection }: { connection: GameConnection } = $props();

	const text = t();
	const room = $derived(connection.state);
	const me = $derived(connection.me);
	const present = $derived((room?.players ?? []).filter((player) => player.connected));
	const canStart = $derived(
		present.length >= MIN_PLAYERS && present.every((player) => player.ready)
	);

	let renaming = $state(false);
	let draftName = $state('');
	let changeButton = $state<HTMLButtonElement | null>(null);

	async function rename(event: SubmitEvent) {
		event.preventDefault();
		const name = draftName.trim();
		renaming = false;
		// The room needs to know now; the cookie needs to know for next time.
		if (name) connection.send({ type: 'set-name', name });
		// The field that had focus is gone; put focus back where they started.
		await tick();
		changeButton?.focus();
		if (!name) return;

		await fetch('/api/name', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ name })
		}).catch(() => {});
	}

	function setSetting(key: keyof RoomSettings, value: number) {
		connection.send({ type: 'set-settings', settings: { [key]: value } });
	}

	/**
	 * Clamp here as well as on the server. When the clamped value is the one the
	 * room already had, no new state comes back to redraw the field, and it
	 * would go on showing a number that is not in force.
	 */
	function changeSetting(key: keyof RoomSettings, input: HTMLInputElement) {
		const { min, max } = SETTING_LIMITS[key];
		const raw = Number(input.value);
		const value = Number.isFinite(raw)
			? Math.min(max, Math.max(min, Math.round(raw)))
			: (room?.settings[key] ?? min);
		input.value = String(value);
		setSetting(key, value);
	}

	const controls: { key: keyof RoomSettings; label: string; hint: string }[] = [
		{ key: 'rounds', label: text.lobby.rounds, hint: text.lobby.roundsHint },
		{ key: 'rerolls', label: text.lobby.redraws, hint: text.lobby.redrawsHint },
		{ key: 'readingSeconds', label: text.lobby.readingTime, hint: text.lobby.readingTimeHint }
	];
</script>

{#if renaming}
	<form class="mb-4 flex gap-2" onsubmit={rename}>
		<label class="sr-only" for="rename">{text.landing.yourName}</label>
		<!-- svelte-ignore a11y_autofocus -->
		<input
			id="rename"
			bind:value={draftName}
			maxlength={MAX_NAME_LENGTH}
			autofocus
			class="border-line-strong bg-surface focus-visible:outline-accent min-w-0 flex-1 rounded-xl border
				px-3 py-2 focus-visible:outline-2"
		/>
		<Button type="submit" variant="secondary">{text.landing.save}</Button>
	</form>
{:else}
	<!-- The padding is a bigger target for a thumb; the margins take it back. -->
	<button
		type="button"
		bind:this={changeButton}
		class="text-muted hover:text-ink -mt-2 mb-2 cursor-pointer py-2 text-sm underline underline-offset-4"
		onclick={() => {
			draftName = me?.name ?? '';
			renaming = true;
		}}
	>
		{text.lobby.changeName}
	</button>
{/if}

{#if connection.isHost}
	<div class="border-line mb-4 grid gap-3 rounded-xl border p-4">
		{#each controls as control (control.key)}
			<label class="flex items-center justify-between gap-3">
				<span>
					<span class="font-semibold">{control.label}</span>
					<span class="text-muted block text-xs">{control.hint}</span>
				</span>
				<input
					type="number"
					min={SETTING_LIMITS[control.key].min}
					max={SETTING_LIMITS[control.key].max}
					value={room?.settings[control.key]}
					onchange={(event) => changeSetting(control.key, event.currentTarget)}
					class="border-line-strong bg-surface focus-visible:outline-accent w-20 shrink-0 rounded-xl border
						px-3 py-2 text-center focus-visible:outline-2"
				/>
			</label>
		{/each}
	</div>
{:else}
	<p class="text-muted mb-4 text-sm">
		{text.lobby.summary(
			room?.settings.rounds ?? 0,
			room?.settings.rerolls ?? 0,
			room?.settings.readingSeconds ?? 0
		)}
	</p>
{/if}

<div class="grid gap-3">
	<Button
		variant={me?.ready ? 'secondary' : 'primary'}
		onclick={() => connection.send({ type: 'set-ready', ready: !me?.ready })}
	>
		{me?.ready ? text.lobby.notReady : text.lobby.ready}
	</Button>

	{#if connection.isHost}
		<Button disabled={!canStart} onclick={() => connection.send({ type: 'start' })}>
			{text.lobby.start}
		</Button>
		{#if !canStart}
			<p class="text-muted text-center text-sm">
				{present.length < MIN_PLAYERS
					? text.lobby.waitingForPlayers(MIN_PLAYERS - present.length)
					: !me?.ready
						? text.lobby.readyWhenYouAre
						: text.lobby.waitingForReady}
			</p>
		{/if}
	{:else}
		<!-- When the tap everyone is waiting on is yours, say so. -->
		<p class="text-muted text-center text-sm">
			{!me?.ready
				? text.lobby.readyWhenYouAre
				: canStart
					? text.lobby.waitingForHost
					: text.lobby.waitingForReady}
		</p>
	{/if}
</div>
