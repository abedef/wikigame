<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Card from '$lib/Card.svelte';
	import { t } from '$lib/i18n';

	const text = t();

	// The error's own message is never shown: it can be the framework's English
	// or the detail of a server fault, and neither is written for a player.
	const heading = $derived(
		page.status === 404 ? text.errorPage.notFoundHeading : text.errorPage.otherHeading
	);
	const body = $derived(
		page.status !== 404
			? text.errorPage.otherBody
			: page.error?.code === 'not-a-room'
				? text.errorPage.notARoom
				: text.errorPage.notFoundBody
	);
</script>

<svelte:head>
	<title>{text.errorPage.title(heading)}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<Card>
	<h1 class="wiki-heading text-2xl">{heading}</h1>
	<p class="text-muted mt-2">{body}</p>
	<a
		class="text-accent mt-4 inline-block font-semibold underline underline-offset-4"
		href={resolve('/')}
	>
		{text.room.back}
	</a>
</Card>
