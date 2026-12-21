import { useEffect, useRef } from 'react';
import { getAuthToken } from './api';

type EventHandler = (eventType: string, data: any) => void;

const ALL_EVENTS = [
  'order:created',
  'order:updated',
  'payment:updated',
  'stock:updated',
  'catalog:updated',
  'finance:updated',
  'settings:updated',
];

// Single shared EventSource per browser tab (prevents exhausting Chrome's 6-connection HTTP/1.1 limit!)
let sharedSource: EventSource | null = null;
let sharedToken: string | null = null;
let refCount = 0;
let closeTimer: number | null = null;
let pollTimer: number | null = null;
let sseDegraded = typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname);
const subscribers = new Set<{ types: Set<string>; orderNumber?: string; fn: EventHandler }>();

function notifyAllPoll() {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  const fired = new Set<EventHandler>();
  for (const sub of subscribers) {
    if (fired.has(sub.fn)) continue;
    fired.add(sub.fn);
    const firstType = sub.types.values().next().value || 'order:updated';
    sub.fn(firstType, { source: 'poll' });
  }
}

function startPolling() {
  if (pollTimer !== null || typeof window === 'undefined') return;
  pollTimer = window.setInterval(() => {
    if (sseDegraded && subscribers.size > 0) {
      notifyAllPoll();
    }
  }, 3000);
}

function stopPolling() {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
}

// BroadcastChannel lets one tab receive updates cleanly if needed
function ensureSource() {
  const token = getAuthToken();
  if (sharedSource && sharedToken === token && sharedSource.readyState !== EventSource.CLOSED) {
    return;
  }
  if (sharedSource) {
    sharedSource.close();
    sharedSource = null;
  }
  sharedToken = token;

  const params = new URLSearchParams();
  if (token) params.set('token', token);
  const url = `/api/events${params.toString() ? `?${params.toString()}` : ''}`;

  // On serverless hosts (e.g. Netlify), SSE connections don't share memory across instances.
  // Use lightweight visibility-aware auto-polling so new orders appear automatically without refresh.
  if (sseDegraded) {
    startPolling();
    return;
  }

  const source = new EventSource(url);
  sharedSource = source;

  source.onerror = () => {
    sseDegraded = true;
    startPolling();
  };

  for (const type of ALL_EVENTS) {
    source.addEventListener(type, (e: MessageEvent) => {
      let parsed: any = {};
      try {
        parsed = JSON.parse(e.data);
      } catch {
        parsed = {};
      }
      const evtOrder = parsed?.payload?.orderNumber;
      for (const sub of subscribers) {
        if (!sub.types.has(type)) continue;
        if (sub.orderNumber && evtOrder && sub.orderNumber !== evtOrder) continue;
        sub.fn(type, parsed);
      }
    });
  }
}

export function reconnectRealtime() {
  if (subscribers.size > 0) {
    sharedToken = '__FORCE__';
    ensureSource();
  }
}

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && sseDegraded && subscribers.size > 0) {
      notifyAllPoll();
    }
  });
  window.addEventListener('focus', () => {
    if (sseDegraded && subscribers.size > 0) {
      notifyAllPoll();
    }
  });
  window.addEventListener('beforeunload', () => {
    stopPolling();
    if (sharedSource) {
      sharedSource.close();
      sharedSource = null;
    }
  });
}

export function useRealtime(
  eventTypes: string[],
  onEvent: EventHandler,
  options: { enabled?: boolean; orderNumber?: string } = {}
) {
  const { enabled = true, orderNumber } = options;
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;
  const typesKey = eventTypes.join(',');

  useEffect(() => {
    if (!enabled) return;
    if (closeTimer !== null) {
      window.clearTimeout(closeTimer);
      closeTimer = null;
    }

    const sub = {
      types: new Set(typesKey.split(',').filter(Boolean)),
      orderNumber,
      fn: (t: string, d: any) => handlerRef.current(t, d),
    };
    subscribers.add(sub);
    refCount += 1;
    ensureSource();

    return () => {
      subscribers.delete(sub);
      refCount = Math.max(0, refCount - 1);
      if (refCount === 0 && sharedSource) {
        closeTimer = window.setTimeout(() => {
          if (refCount === 0 && sharedSource) {
            sharedSource.close();
            sharedSource = null;
            sharedToken = null;
          }
          closeTimer = null;
        }, 500);
      }
    };
  }, [enabled, orderNumber, typesKey]);
}
