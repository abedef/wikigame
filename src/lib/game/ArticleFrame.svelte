<script lang="ts">
	import { t } from '$lib/i18n';

	let { title }: { title: string } = $props();

	const text = t();
	let expanded = $state(false);

	$effect(() => {
		void title;
		expanded = false;
	});
</script>

<!--
	The rest of the article, served from our own origin with the links taken
	out. It is read here rather than opened in a tab for two reasons: an
	activity iframe cannot open one, and a reader who can follow links is
	reading something other than the article everyone else will be asked
	about. The sandbox grants neither scripts nor navigation, so the copy is
	inert whatever the markup happens to contain.
-->
<button
	type="button"
	class="text-accent mt-2 cursor-pointer py-2 text-sm font-semibold underline underline-offset-4"
	onclick={() => (expanded = !expanded)}
>
	{expanded ? text.reading.closeFull : text.reading.openFull}
</button>
{#if expanded}
	<iframe
		{title}
		src="/api/article/{encodeURIComponent(title)}"
		sandbox=""
		referrerpolicy="no-referrer"
		class="border-line-soft bg-panel mt-3 h-[55vh] w-full rounded-xl border"
	></iframe>
{/if}
