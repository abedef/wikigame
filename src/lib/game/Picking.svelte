<script lang="ts">
	import { t } from '$lib/i18n';
	import Button from '$lib/Button.svelte';
	import type { GameConnection } from '$lib/game-connection.svelte';
	import ArticleHeading from './ArticleHeading.svelte';

	let { connection }: { connection: GameConnection } = $props();

	const text = t();
	const room = $derived(connection.state);
	const own = $derived(connection.own);
	// Only players who are here: the server does not wait for anybody else, so
	// counting them would report a wait that is not happening.
	const picking = $derived(
		(room?.players ?? []).filter((player) => player.id !== room?.guesserId && player.connected)
	);
	const settled = $derived(picking.filter((player) => player.lockedIn).length);
	const total = $derived(picking.length);
	const hostName = $derived(room?.players.find((player) => player.isHost)?.name ?? '');

	/**
	 * A redraw is a round trip to Wikipedia. Until the new article arrives the
	 * button says so and cannot be pressed again; an error, a reconnect or a
	 * long enough wait gives it back. Lock stays live: locking in mid-redraw
	 * keeps the article on screen.
	 */
	let drawing = $state(false);
	// Primitives, so the effects below rerun when these change and not on every
	// state message, which arrive for anybody's progress.
	const candidateTitle = $derived(own.candidate?.title);
	const waitingForDeal = $derived(room?.dealing ?? false);

	let drawTimer: ReturnType<typeof setTimeout> | undefined;
	function redraw() {
		if (connection.status !== 'open') return;
		drawing = true;
		connection.send({ type: 'reroll' });
		clearTimeout(drawTimer);
		drawTimer = setTimeout(() => (drawing = false), 10_000);
	}
	$effect(() => () => clearTimeout(drawTimer));

	$effect(() => {
		void candidateTitle;
		void connection.status;
		drawing = false;
		clearTimeout(drawTimer);
	});
	// Only an error arriving gives the button back. The redraw's own state
	// message clears any earlier error before the new article is in, and that
	// clearing must not count.
	$effect(() => {
		if (connection.error) {
			drawing = false;
			clearTimeout(drawTimer);
		}
	});

	/**
	 * A deal that is taking far longer than usual has probably failed. The error
	 * that says so is cleared by the next state message, so this is what stays
	 * on screen and tells the table the way out.
	 */
	let slow = $state(false);
	$effect(() => {
		slow = false;
		if (!waitingForDeal) return;
		const timer = setTimeout(() => (slow = true), 8000);
		return () => clearTimeout(timer);
	});
</script>

{#if connection.isGuesser}
	<p class="font-semibold">{text.picking.guesserLead}</p>
	<p class="text-muted mt-2">{text.picking.guesserBody}</p>
	<!-- With nobody here to pick, the round cannot move until somebody is back,
	     and restarting it would only deal to the same empty seats. -->
	<p class="text-muted mt-4 text-sm">
		{total === 0 ? text.picking.everyoneAway : text.picking.settled(settled, total)}
	</p>
	{#if waitingForDeal && slow && total > 0}
		<p class="text-muted mt-2 text-sm">
			{connection.isHost ? text.picking.slowDealHost : text.picking.slowDeal(hostName)}
		</p>
	{/if}
{:else if own.lockedIn}
	<p class="font-semibold">{text.picking.lockedIn}</p>
	<p class="text-muted mt-2">{text.picking.waitingOthers(settled, total)}</p>
{:else if own.candidate}
	<p class="text-muted text-sm">{text.picking.hint}</p>
	<div class="mt-4">
		<ArticleHeading article={own.candidate} />
	</div>
	<div class="mt-4 grid gap-2 sm:grid-cols-2">
		<Button
			variant="secondary"
			disabled={own.rerollsLeft === 0 || drawing || connection.status !== 'open'}
			onclick={redraw}
		>
			{drawing
				? text.picking.drawing
				: own.rerollsLeft > 0
					? text.picking.redraw(own.rerollsLeft)
					: text.picking.noRedraws}
		</Button>
		<Button onclick={() => connection.send({ type: 'lock-in' })}>{text.picking.lockThisIn}</Button>
	</div>
{:else}
	<p class="text-muted">{text.picking.drawing}</p>
	{#if slow}
		<p class="text-muted mt-2 text-sm">
			{connection.isHost ? text.picking.slowDealHost : text.picking.slowDeal(hostName)}
		</p>
	{/if}
{/if}
