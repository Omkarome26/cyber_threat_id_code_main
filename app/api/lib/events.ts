export type SocEventType =
  | "critical_alert"
  | "threat_ingested"
  | "status_changed"
  | "incident_simulated";

export interface SocEvent {
  id: string;
  type: SocEventType;
  timestamp: string;
  payload: Record<string, unknown>;
}

type Listener = (event: SocEvent) => void;

const listeners = new Set<Listener>();

export function emitSocEvent(
  type: SocEventType,
  payload: Record<string, unknown>
): SocEvent {
  const event: SocEvent = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    timestamp: new Date().toISOString(),
    payload,
  };

  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Ignore individual broken stream subscribers
    }
  }

  return event;
}

export function subscribeSocEvents(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
