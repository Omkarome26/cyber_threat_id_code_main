import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

interface LiveStreamContextValue {
  paused: boolean;
  setPaused: (paused: boolean) => void;
  togglePaused: () => void;
  sseConnected: boolean;
  setSseConnected: (connected: boolean) => void;
  lastUpdatedAt: number;
  markUpdated: () => void;
}

const LiveStreamContext = createContext<LiveStreamContextValue | null>(null);

export function LiveStreamProvider({ children }: { children: ReactNode }) {
  const [paused, setPaused] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(() => Date.now());

  const markUpdated = useCallback(() => {
    setLastUpdatedAt(Date.now());
  }, []);

  const togglePaused = useCallback(() => {
    setPaused((p) => !p);
  }, []);

  const value = useMemo(
    () => ({
      paused,
      setPaused,
      togglePaused,
      sseConnected,
      setSseConnected,
      lastUpdatedAt,
      markUpdated,
    }),
    [paused, togglePaused, sseConnected, lastUpdatedAt, markUpdated]
  );

  return (
    <LiveStreamContext.Provider value={value}>
      {children}
    </LiveStreamContext.Provider>
  );
}

export function useSecondsAgo(): number {
  const ctx = useContext(LiveStreamContext);
  const lastUpdatedAt = ctx?.lastUpdatedAt ?? Date.now();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  return Math.max(0, Math.floor((now - lastUpdatedAt) / 1000));
}

export function useLiveStream() {
  const ctx = useContext(LiveStreamContext);

  if (!ctx) {
    return {
      paused: false,
      setPaused: () => {},
      togglePaused: () => {},
      sseConnected: false,
      setSseConnected: () => {},
      lastUpdatedAt: Date.now(),
      markUpdated: () => {},
    };
  }

  return ctx;
}
