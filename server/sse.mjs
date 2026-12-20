// Lightweight Server-Sent Events (SSE) broadcaster for real-time sync
// across Customer Order Tracking, Admin Panel, and Owner Dashboard.

const clients = new Set();

export function addSseClient(req, res, meta = {}) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, time: new Date().toISOString() })}\n\n`);

  const client = { res, role: meta.role || 'public', userId: meta.userId || null, orderNumber: meta.orderNumber || null };
  clients.add(client);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      clients.delete(client);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });
}

export function broadcastEvent(eventType, payload = {}, options = {}) {
  const { roles = null, orderNumber = null, userId = null } = options;
  const serialized = `event: ${eventType}\ndata: ${JSON.stringify({
    type: eventType,
    payload,
    timestamp: new Date().toISOString(),
  })}\n\n`;

  for (const client of clients) {
    const roleMatch = !roles || roles.includes(client.role);
    const orderMatch = !orderNumber || client.orderNumber === orderNumber || ['admin', 'owner'].includes(client.role);
    const userMatch = !userId || client.userId === userId || ['admin', 'owner'].includes(client.role);
    if (roleMatch && (orderMatch || userMatch)) {
      try {
        client.res.write(serialized);
      } catch {
        clients.delete(client);
      }
    }
  }
}

export function getActiveClientCount() {
  return clients.size;
}
