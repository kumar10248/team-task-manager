'use client';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  ReactNode,
} from 'react';
import { useAuth } from './auth-context';
import { getApiBaseUrl, tokenHelpers } from './api';

export type RealtimeEventType =
  | 'connected'
  | 'notification:new'
  | 'notifications:released'
  | 'attendance:updated'
  | 'task:updated'
  | 'comment:updated'
  | 'triage:updated'
  | 'cycle:updated'
  | 'module:updated'
  | 'meeting:updated'
  | 'admin:activity';

export interface RealtimeEventPayload {
  projectId?: string;
  taskId?: string;
  ticketId?: string;
  cycleId?: string;
  moduleId?: string;
  meetingId?: string;
  userId?: string;
  actorId?: string;
  action?: string;
  timestamp?: number;
  [key: string]: unknown;
}

type Listener = (payload: RealtimeEventPayload) => void;

interface RealtimeContextValue {
  connected: boolean;
  subscribe: (eventType: RealtimeEventType, listener: Listener) => () => void;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  connected: false,
  subscribe: () => () => {},
});

const SUBSCRIBED_EVENTS: RealtimeEventType[] = [
  'connected',
  'notification:new',
  'notifications:released',
  'attendance:updated',
  'task:updated',
  'comment:updated',
  'triage:updated',
  'cycle:updated',
  'module:updated',
  'meeting:updated',
  'admin:activity',
];

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const listenersRef = useRef<Map<RealtimeEventType, Set<Listener>>>(new Map());
  const pushEnabledRef = useRef<boolean>(false);

  useEffect(() => {
    pushEnabledRef.current = Boolean(user?.preferences?.pushNotifs);
  }, [user?.preferences?.pushNotifs]);

  const subscribe = useCallback((eventType: RealtimeEventType, listener: Listener) => {
    let set = listenersRef.current.get(eventType);
    if (!set) {
      set = new Set();
      listenersRef.current.set(eventType, set);
    }
    set.add(listener);
    return () => {
      const current = listenersRef.current.get(eventType);
      if (current) {
        current.delete(listener);
        if (current.size === 0) {
          listenersRef.current.delete(eventType);
        }
      }
    };
  }, []);

  const userId = user?._id || '';

  useEffect(() => {
    if (!userId || typeof window === 'undefined' || typeof EventSource === 'undefined') {
      const resetTimer = setTimeout(() => setConnected(false), 0);
      return () => clearTimeout(resetTimer);
    }

    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;
    let attempt = 0;

    const dispatch = (eventType: RealtimeEventType, payload: RealtimeEventPayload) => {
      const listeners = listenersRef.current.get(eventType);
      if (!listeners || listeners.size === 0) return;
      for (const fn of Array.from(listeners)) {
        try {
          fn(payload);
        } catch (err) {
          console.error('[RealtimeProvider] listener error:', err);
        }
      }
    };

    const connect = () => {
      if (disposed) return;
      const token = tokenHelpers.get();
      const base = getApiBaseUrl();
      const url = `${base}/api/events/stream${token ? `?token=${encodeURIComponent(token)}` : ''}`;

      try {
        es = new EventSource(url, { withCredentials: true });
      } catch {
        setConnected(false);
        return;
      }

      es.onopen = () => {
        attempt = 0;
        setConnected(true);
      };

      for (const evt of SUBSCRIBED_EVENTS) {
        es.addEventListener(evt, (event: MessageEvent) => {
          if (evt === 'connected') {
            setConnected(true);
          }
          let parsed: RealtimeEventPayload = {};
          if (typeof event.data === 'string' && event.data) {
            try {
              parsed = JSON.parse(event.data) as RealtimeEventPayload;
            } catch {
              parsed = {};
            }
          }
          dispatch(evt, parsed);
          if (
            evt === 'notification:new' &&
            pushEnabledRef.current &&
            typeof window !== 'undefined' &&
            'Notification' in window &&
            window.Notification.permission === 'granted'
          ) {
            try {
              const title = 'Karyoflow';
              const body =
                typeof parsed.text === 'string' && parsed.text.trim()
                  ? parsed.text
                  : 'You have a new workspace notification.';
              const browserNotif = new window.Notification(title, {
                body,
                icon: '/icon-192.png',
                tag: typeof parsed._id === 'string' ? parsed._id : undefined,
              });
              browserNotif.onclick = () => {
                window.focus();
                browserNotif.close();
              };
            } catch {
              // Ignore browser Notification constructor errors (e.g. mobile WebView)
            }
          }
        });
      }

      es.onerror = () => {
        setConnected(false);
        es?.close();
        es = null;
        if (disposed) return;
        attempt += 1;
        const delay = Math.min(20000, 2000 * Math.pow(2, Math.min(attempt - 1, 3)));
        reconnectTimer = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      es?.close();
      es = null;
    };
  }, [userId]);

  return (
    <RealtimeContext.Provider value={{ connected, subscribe }}>
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtimeStatus(): { connected: boolean } {
  const { connected } = useContext(RealtimeContext);
  return { connected };
}

export function useRealtimeEvent(
  eventType: RealtimeEventType,
  handler: (payload: RealtimeEventPayload) => void
) {
  const { subscribe } = useContext(RealtimeContext);
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    return subscribe(eventType, (payload) => {
      handlerRef.current(payload);
    });
  }, [eventType, subscribe]);
}
