<script lang="ts">
  import { icons, type IconName } from '#lib/icons.ts';

  let {
    icon,
    size = 18,
    class: className = '',
  }: {
    icon: IconName;
    size?: number;
    class?: string;
  } = $props();
</script>

<span
  class={['inline-block shrink-0', icons[icon], className]}
  style="width: {size}px; height: {size}px;"
  aria-hidden="true"
></span>
