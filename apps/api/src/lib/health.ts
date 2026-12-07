export interface ReadinessCheckResult {
  name: string;
  ok: boolean;
  latency_ms: number;
  error?: string;
}

export interface ReadinessReport {
  status: 'ok' | 'degraded';
  checks: Record<string, ReadinessCheckResult>;
}

type ReadinessCheck = () => Promise<void> | void;

const checks = new Map<string, ReadinessCheck>();

/**
 * Registers a dependency probe (Postgres, BU API, ...) for `/v1/health/ready`.
 * A check signals failure by throwing.
 */
export function registerReadinessCheck(name: string, check: ReadinessCheck): void {
  checks.set(name, check);
}

export async function runReadinessChecks(): Promise<ReadinessReport> {
  const results = await Promise.all(
    [...checks.entries()].map(async ([name, check]) => {
      const startedAt = performance.now();

      try {
        await check();
        return [
          name,
          { name, ok: true, latency_ms: Math.round((performance.now() - startedAt) * 10) / 10 },
        ] as const;
      } catch (error) {
        return [
          name,
          {
            name,
            ok: false,
            latency_ms: Math.round((performance.now() - startedAt) * 10) / 10,
            error: error instanceof Error ? error.message : 'unknown error',
          },
        ] as const;
      }
    }),
  );

  const report: ReadinessReport = { status: 'ok', checks: {} };

  for (const [name, result] of results) {
    report.checks[name] = result;
    if (!result.ok) report.status = 'degraded';
  }

  return report;
}
