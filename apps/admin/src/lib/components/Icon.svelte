<script lang="ts">
  import Icon from '@iconify/svelte';

  let {
    icon,
    size = 18,
    class: className = '',
    strokeWidth
  }: {
    icon: string;
    size?: number;
    class?: string;
    strokeWidth?: number;
  } = $props();
</script>

<Icon
  {icon}
  width={size}
  height={size}
  class={className}
  aria-hidden="true"
  {...strokeWidth ? { 'stroke-width': strokeWidth } : {}}
/>
