<script lang="ts">
	import type { ArticleCard } from '$lib/protocol';

	let {
		article,
		href = null,
		openExternal
	}: {
		article: ArticleCard;
		href?: string | null;
		openExternal?: (url: string) => void;
	} = $props();
</script>

<div class="border-line bg-surface rounded-xl border p-4">
	{#if href}
		<!-- These go out to Wikipedia, not to a route in this app. -->
		<!-- A heading either way, one level under the stage's, so the outline reads
		     stage, then article. -->
		<h2>
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a
				{href}
				target="_blank"
				rel="noreferrer"
				onclick={openExternal
					? (event) => {
							event.preventDefault();
							openExternal(href);
						}
					: undefined}
				class="decoration-accent font-serif text-2xl break-words underline underline-offset-4"
			>
				{article.title}
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		</h2>
	{:else}
		<h2 class="font-serif text-2xl break-words">{article.title}</h2>
	{/if}
</div>
