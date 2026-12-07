<script lang="ts">
  let { status, label }: { status: string; label?: string } = $props();

  const styles: Record<string, string> = {
    ACTIVE: 'badge-success',
    CONFORMANT: 'badge-info',
    PENDING: 'badge-warning',
    UNREGISTERED: 'badge-ghost',
    SUSPENDED: 'badge-error',
    DRAFT: 'badge-ghost',
    SENT: 'badge-info',
    PARTIAL: 'badge-warning',
    PAID: 'badge-success',
    SETTLED: 'badge-success',
    DISPUTED: 'badge-error',
    OPEN: 'badge-ghost',
    DUE_SOON: 'badge-warning',
    OVERDUE: 'badge-error',
    PLANNING: 'badge-ghost',
    ON_HOLD: 'badge-warning',
    COMPLETED: 'badge-info',
    SUBMITTED: 'badge-warning',
    ACCEPTED: 'badge-info',
    IN_PROGRESS: 'badge-info',
    DELIVERED: 'badge-success',
    CLOSED: 'badge-neutral',
    REJECTED: 'badge-error',
    NEW: 'badge-ghost',
    QUALIFYING: 'badge-warning',
    PURSUING: 'badge-info',
    WON: 'badge-success',
    LOST: 'badge-error',
    LOW: 'badge-ghost',
    NORMAL: 'badge-info',
    HIGH: 'badge-warning',
    URGENT: 'badge-error',
    ACTIVE_USER: 'badge-success',
    INVITED: 'badge-warning',
    info: 'badge-info',
    warning: 'badge-warning',
    critical: 'badge-error',
  };

  const human = (value: string): string =>
    value
      .toLowerCase()
      .split('_')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
</script>

<span class="badge badge-sm whitespace-nowrap {styles[status] ?? 'badge-ghost'}">
  {label ?? human(status)}
</span>
