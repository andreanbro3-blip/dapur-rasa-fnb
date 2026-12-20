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
const subscribers = new Set<{ types: Set<string>; orderNumber?: string; fn: EventHandler }>();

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

  const source = new EventSource(url);
  sharedSource = source;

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
  window.addEventListener('beforeunload', () => {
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
