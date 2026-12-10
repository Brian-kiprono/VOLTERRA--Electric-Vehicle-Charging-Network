import crypto from 'node:crypto';
import http from 'node:http';
import express from 'express';
import { WebSocketServer, type WebSocket } from 'ws';

/**
 * VOLTERRA OCPP 1.6J / 2.0.1 Persistent WebSocket Gateway
 * Designed for Google Cloud Run or container hosting (NOT serverless functions).
 */
const PORT = Number(process.env.PORT || 8080);
const SHARED_SECRET = process.env.OCPP_GATEWAY_SHARED_SECRET || '';

interface ConnectedCharger {
  chargePointId: string;
  protocol: string;
  socket: WebSocket;
  lastHeartbeatAt: string;
}

const activeChargers = new Map<string, ConnectedCharger>();
const app = express();
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'volterra-ocpp-gateway',
    connectedChargePoints: activeChargers.size,
  });
});

app.post('/commands', (req, res) => {
  const providedSecret = req.headers['x-gateway-secret'];
  if (!SHARED_SECRET || providedSecret !== SHARED_SECRET) {
    res.status(401).json({ error: 'Unauthorized gateway command request.' });
    return;
  }

  const { chargePointId, command, connectorId } = req.body as {
    chargePointId?: string;
    command?: string;
    connectorId?: number;
  };

  if (!chargePointId || !command) {
    res.status(400).json({ error: 'Missing chargePointId or command.' });
    return;
  }

  const charger = activeChargers.get(chargePointId);
  if (!charger) {
    res.status(404).json({
      error: `Charge point ${chargePointId} is not currently connected via OCPP WebSocket.`,
    });
    return;
  }

  const messageId = crypto.randomUUID();
  const payload = JSON.stringify([2, messageId, command, { connectorId: connectorId ?? 1 }]);
  charger.socket.send(payload);
  res.json({ dispatched: true, messageId, chargePointId, command });
});

const server = http.createServer(app);
const wss = new WebSocketServer({
  server,
  handleProtocols: (protocols) => {
    if (protocols.has('ocpp2.0.1')) return 'ocpp2.0.1';
    if (protocols.has('ocpp1.6')) return 'ocpp1.6';
    return false;
  },
});

wss.on('connection', (socket, req) => {
  const urlPath = req.url || '/';
  const chargePointId = urlPath.replace(/^\/ocpp\//, '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!chargePointId) {
    socket.close(1008, 'ChargePointId required');
    return;
  }

  activeChargers.set(chargePointId, {
    chargePointId,
    protocol: socket.protocol || 'ocpp1.6',
    socket,
    lastHeartbeatAt: new Date().toISOString(),
  });

  socket.on('message', (raw) => {
    try {
      const frame = JSON.parse(raw.toString()) as [number, string, string, Record<string, unknown>];
      const [messageTypeId, uniqueId, action] = frame;
      if (messageTypeId !== 2) return;

      const entry = activeChargers.get(chargePointId);
      if (entry) {
        entry.lastHeartbeatAt = new Date().toISOString();
      }

      if (action === 'BootNotification') {
        socket.send(
          JSON.stringify([
            3,
            uniqueId,
            { status: 'Accepted', currentTime: new Date().toISOString(), interval: 60 },
          ])
        );
      } else if (action === 'Heartbeat') {
        socket.send(JSON.stringify([3, uniqueId, { currentTime: new Date().toISOString() }]));
      } else if (action === 'StatusNotification' || action === 'MeterValues') {
        socket.send(JSON.stringify([3, uniqueId, {}]));
      }
    } catch {
      // Ignore malformed OCPP JSON frames
    }
  });

  socket.on('close', () => {
    activeChargers.delete(chargePointId);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`VOLTERRA OCPP Gateway listening on port ${PORT}`);
});
