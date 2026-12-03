<script lang="ts">
  import type { Snippet } from 'svelte';

  let { children, class: className = '' }: { children: Snippet; class?: string } = $props();
</script>

<div class="overflow-x-auto">
  <table class="table table-sm {className}">
    {@render children()}
  </table>
</div>
