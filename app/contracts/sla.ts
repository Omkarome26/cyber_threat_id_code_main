export type SlaSeverity = "critical" | "high" | "medium" | "low";

export const SLA_MINUTES_BY_SEVERITY: Record<SlaSeverity, number> = {
  critical: 15,
  high: 60,
  medium: 240,
  low: 1440,
};

export interface SlaEvaluation {
  slaMinutes: number;
  deadlineAt: Date;
  remainingMs: number;
  breached: boolean;
  compliant: boolean;
  label: string;
}

export function formatSlaDuration(absMs: number): string {
  const totalMinutes = Math.max(0, Math.floor(absMs / 60000));
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours < 24) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

export function evaluateThreatSla(
  threat: {
    severity: string;
    status: string;
    createdAt: Date | string;
    updatedAt?: Date | string;
  },
  nowMs = Date.now()
): SlaEvaluation {
  const sev = (
    threat.severity in SLA_MINUTES_BY_SEVERITY ? threat.severity : "medium"
  ) as SlaSeverity;
  const slaMinutes = SLA_MINUTES_BY_SEVERITY[sev];
  const createdMs = new Date(threat.createdAt).getTime();
  const deadlineMs = createdMs + slaMinutes * 60 * 1000;
  const deadlineAt = new Date(deadlineMs);

  const isClosed = threat.status === "mitigated" || threat.status === "resolved";
  if (isClosed) {
    const resolvedMs = threat.updatedAt ? new Date(threat.updatedAt).getTime() : nowMs;
    const withinSla = resolvedMs <= deadlineMs;
    return {
      slaMinutes,
      deadlineAt,
      remainingMs: 0,
      breached: !withinSla,
      compliant: withinSla,
      label: withinSla ? "Met SLA" : "Resolved Late",
    };
  }

  const remainingMs = deadlineMs - nowMs;
  const breached = remainingMs <= 0;
  return {
    slaMinutes,
    deadlineAt,
    remainingMs,
    breached,
    compliant: !breached,
    label: breached
      ? `Breached ${formatSlaDuration(Math.abs(remainingMs))}`
      : `${formatSlaDuration(remainingMs)} left`,
  };
}

export function computeSlaCompliancePercent(
  threats: Array<{
    severity: string;
    status: string;
    createdAt: Date | string;
    updatedAt?: Date | string;
  }>,
  nowMs = Date.now()
): number {
  if (threats.length === 0) return 100;
  const compliantCount = threats.filter((t) => evaluateThreatSla(t, nowMs).compliant).length;
  return Math.round((compliantCount / threats.length) * 100);
}
