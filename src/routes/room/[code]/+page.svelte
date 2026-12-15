<script lang="ts">
	import Card from '$lib/Card.svelte';
	import Table from '$lib/game/Table.svelte';
	import { GameConnection } from '$lib/game-connection.svelte';
	import { resolve } from '$app/paths';
	import { t } from '$lib/i18n';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const text = t();

	let connection = $state<GameConnection | null>(null);

	$effect(() => {
		const live = new GameConnection(data.code, data.session.token, data.session.name);
		connection = live;
		live.connect();
		return () => live.close();
	});

	const room = $derived(connection?.state ?? null);
	const copyable = $derived(typeof navigator !== 'undefined' && !!navigator.clipboard);
	// On a phone the invite is going into a chat app, and the share sheet gets it
	// there in one step instead of copy, switch app, paste.
	const shareable = $derived(
		typeof navigator !== 'undefined' && !!navigator.share && matchMedia('(pointer: coarse)').matches
	);

	let copied = $state(false);
	async function copyInvite() {
		try {
			await navigator.clipboard.writeText(location.href);
			copied = true;
			setTimeout(() => (copied = false), 1500);
		} catch {
			// Clipboard write can fail in restricted contexts.
		}
	}

	async function invite() {
		if (!shareable) return copyInvite();
		try {
			await navigator.share({ title: text.meta.inviteTitle, url: location.href });
		} catch (cause) {
			// Closing the sheet is not a failure; anything else falls back to copying.
			if ((cause as Error)?.name !== 'AbortError' && copyable) await copyInvite();
		}
	}
</script>

<svelte:head>
	<title>{text.meta.roomTitle(data.code)}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#if connection?.error && connection.status === 'closed'}
	<Card>
		<h1 class="wiki-heading text-2xl">{text.room.cantJoin(data.code)}</h1>
		<p class="text-muted mt-2">{text.errors[connection.error.code] ?? connection.error.message}</p>
		<a
			class="text-accent mt-4 inline-block font-semibold underline underline-offset-4"
			href={resolve('/')}
		>
			{text.room.back}
		</a>
	</Card>
{:else if !room || !connection}
	<Card>
		<p class="text-muted text-center">{text.room.connectingTo(data.code)}</p>
	</Card>
{:else}
	<Table
		{connection}
		eyebrow={room.stage === 'lobby'
			? text.room.label
			: room.stage === 'finished'
				? text.room.withCode(room.code)
				: text.room.roundOf(room.round, room.settings.rounds)}
	>
		{#snippet actions()}
			{#if room.stage === 'lobby' && (shareable || copyable)}
				<!-- The padding is a bigger target for a thumb; the negative margin
				     keeps the row where it was. -->
				<button
					type="button"
					onclick={invite}
					class="text-accent -my-2 shrink-0 cursor-pointer py-2 text-sm underline underline-offset-4"
				>
					{copied
						? text.room.inviteCopied
						: shareable
							? text.room.shareInvite
							: text.room.copyInvite}
				</button>
			{/if}
		{/snippet}

		{#snippet beneathHeading()}
			{#if room.stage === 'lobby'}
				<!-- Read out loud to get everybody else in, so it is the biggest thing
				     on the screen while the room is filling up. -->
				<p class="text-muted mt-1 text-4xl font-black tracking-[0.2em]">{room.code}</p>
			{/if}
		{/snippet}
	</Table>
{/if}
