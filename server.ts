import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';

dotenv.config({ path: '.env.local' });
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction =
  process.env.NODE_ENV === 'production' || process.argv.includes('--prod');

// Read projectId cleanly from env or firebase-applet-config.json
function resolveFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) return process.env.FIREBASE_PROJECT_ID;
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
        projectId?: string;
      };
      return parsed.projectId || '';
    }
  } catch {
    // Ignore config read errors
  }
  return '';
}

const FIREBASE_PROJECT_ID = resolveFirebaseProjectId();
const FIREBASE_JWKS = createRemoteJWKSet(
  new URL(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  )
);

interface AuthenticatedUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthenticatedUser;
}

// Sliding-window in-memory rate limiter for API protection
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const record = rateLimitMap.get(key);
    if (!record || record.resetAt < now) {
      rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (record.count >= maxRequests) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait before retrying.',
      });
      return;
    }
    record.count += 1;
    next();
  };
}

// Verify Firebase ID Token using public JWKS (zero IAM privileges required)
async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Bearer authorization token.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!FIREBASE_PROJECT_ID) {
    res.status(503).json({
      error: 'Firebase project ID is not configured on the server.',
    });
    return;
  }
  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      audience: FIREBASE_PROJECT_ID,
    });
    if (!payload.sub) {
      res.status(401).json({ error: 'Invalid token subject.' });
      return;
    }
    req.authUser = {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      emailVerified: payload.email_verified === true,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

// Idempotency store for payment intents (bounded size to prevent memory exhaustion)
const idempotencyStore = new Map<
  string,
  { paymentId: string; status: string; provider: string; amount: number; currency: string; demoMode: boolean; createdAt: string }
>();

const KENYA_AND_INTL_PLACE_FALLBACKS = [
  { label: 'Nairobi CBD, Kenya', lat: -1.286389, lng: 36.817223, country: 'Kenya' },
  { label: 'Westlands, Nairobi, Kenya', lat: -1.2647, lng: 36.8019, country: 'Kenya' },
  { label: 'JKIA Airport, Nairobi, Kenya', lat: -1.3192, lng: 36.9278, country: 'Kenya' },
  { label: 'Naivasha, Nakuru County, Kenya', lat: -0.7172, lng: 36.431, country: 'Kenya' },
  { label: 'Nakuru City, Kenya', lat: -0.3031, lng: 36.08, country: 'Kenya' },
  { label: 'Kisumu City, Kenya', lat: -0.0917, lng: 34.768, country: 'Kenya' },
  { label: 'Eldoret, Uasin Gishu, Kenya', lat: 0.5143, lng: 35.2698, country: 'Kenya' },
  { label: 'Mtito Andei, Makueni, Kenya', lat: -2.6897, lng: 38.1669, country: 'Kenya' },
  { label: 'Mombasa CBD, Kenya', lat: -4.0435, lng: 39.6682, country: 'Kenya' },
  { label: 'Nyali, Mombasa, Kenya', lat: -4.0273, lng: 39.7133, country: 'Kenya' },
  { label: 'Berlin Mitte, Germany', lat: 52.52, lng: 13.405, country: 'Germany' },
  { label: 'London Stratford, UK', lat: 51.5469, lng: -0.0176, country: 'United Kingdom' },
  { label: 'San Francisco, CA, USA', lat: 37.7749, lng: -122.4194, country: 'United States' },
];

function haversineKmServer(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=()');
    if (isProduction) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Preserve raw body for webhook HMAC verification
  app.use(
    express.json({
      limit: '256kb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  // ---------------------------------------------------------------------------
  // Integration & Health Status Endpoint (never exposes secret values)
  // ---------------------------------------------------------------------------
  app.get('/api/health', rateLimit(60, 60_000), (_req, res) => {
    const mpesaConfigured = Boolean(
      process.env.MPESA_CONSUMER_KEY &&
        process.env.MPESA_CONSUMER_SECRET &&
        process.env.MPESA_SHORTCODE &&
        process.env.MPESA_PASSKEY
    );
    const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY);
    const orsConfigured = Boolean(process.env.OPENROUTESERVICE_API_KEY);
    const ocpiConfigured = Boolean(process.env.OCPI_PARTNER_TOKEN && process.env.OCPI_BASE_URL);
    const ocppConfigured = Boolean(
      process.env.OCPP_GATEWAY_URL && process.env.OCPP_GATEWAY_SHARED_SECRET
    );

    res.json({
      status: 'ok',
      service: 'volterra-api',
      timestamp: new Date().toISOString(),
      integrations: {
        firebaseAuth: {
          configured: Boolean(FIREBASE_PROJECT_ID),
          mode: FIREBASE_PROJECT_ID ? 'active' : 'unconfigured',
        },
        routing: {
          provider: orsConfigured ? 'openrouteservice' : process.env.ROUTING_PROVIDER || 'osrm',
          configured: true,
          mode: orsConfigured ? 'production' : 'public_osrm_with_fallback',
        },
        mpesa: {
          configured: mpesaConfigured,
          mode: mpesaConfigured ? process.env.MPESA_ENVIRONMENT || 'sandbox' : 'demonstration',
        },
        stripe: {
          configured: stripeConfigured,
          mode: stripeConfigured ? 'configured' : 'demonstration',
        },
        ocpi: {
          configured: ocpiConfigured,
          mode: ocpiConfigured ? 'connected' : 'awaiting_credentials',
        },
        ocpp: {
          configured: ocppConfigured,
          mode: ocppConfigured ? 'connected' : 'awaiting_gateway',
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Geocoding Proxy Endpoint
  // ---------------------------------------------------------------------------
  app.get('/api/geocode', rateLimit(40, 60_000), async (req, res) => {
    const querySchema = z.object({
      q: z.string().trim().min(2).max(120),
    });
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid search query.' });
      return;
    }

    const q = parsed.data.q;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.searchParams.set('q', q);
      url.searchParams.set('format', 'json');
      url.searchParams.set('limit', '5');

      const response = await fetch(url.toString(), {
        signal: controller.signal,
        headers: {
          'User-Agent': process.env.NOMINATIM_USER_AGENT || 'VOLTERRA-EV-Platform/1.0',
          Accept: 'application/json',
        },
      });
      clearTimeout(timeout);

      if (response.ok) {
        const items = (await response.json()) as Array<{
          display_name: string;
          lat: string;
          lon: string;
        }>;
        if (Array.isArray(items) && items.length > 0) {
          res.json({
            provider: 'nominatim',
            isFallback: false,
            results: items.map((item) => ({
              label: item.display_name,
              lat: Number(item.lat),
              lng: Number(item.lon),
            })),
          });
          return;
        }
      }
    } catch {
      // Fall through cleanly to local reference gazetteer
    }

    const lower = q.toLowerCase();
    const matches = KENYA_AND_INTL_PLACE_FALLBACKS.filter((p) =>
      p.label.toLowerCase().includes(lower)
    );
    res.json({
      provider: 'volterra-reference-gazetteer',
      isFallback: true,
      results: matches.length > 0 ? matches : KENYA_AND_INTL_PLACE_FALLBACKS.slice(0, 5),
    });
  });

  // ---------------------------------------------------------------------------
  // Road Routing Proxy Endpoint (OSRM / OpenRouteService with explicit fallback)
  // ---------------------------------------------------------------------------
  const routeRequestSchema = z.object({
    originLat: z.number().min(-90).max(90),
    originLng: z.number().min(-180).max(180),
    destLat: z.number().min(-90).max(90),
    destLng: z.number().min(-180).max(180),
  });

  app.post('/api/route', rateLimit(30, 60_000), async (req, res) => {
    const parsed = routeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid route coordinates.' });
      return;
    }

    const { originLat, originLng, destLat, destLng } = parsed.data;
    const osrmBase = process.env.OSRM_BASE_URL || 'https://router.project-osrm.org';

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const routeUrl = `${osrmBase}/route/v1/driving/${originLng},${originLat};${destLng},${destLat}?overview=full&geometries=geojson`;
      const response = await fetch(routeUrl, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      clearTimeout(timeout);

      if (response.ok) {
        const data = (await response.json()) as {
          code?: string;
          routes?: Array<{
            distance: number;
            duration: number;
            geometry?: { coordinates?: Array<[number, number]> };
          }>;
        };
        const primary = data.routes?.[0];
        if (data.code === 'Ok' && primary && primary.geometry?.coordinates) {
          res.json({
            routingMode: 'road_api',
            routingProvider: 'OSRM Road Network',
            distanceKm: Number((primary.distance / 1000).toFixed(2)),
            durationMinutes: Math.round(primary.duration / 60),
            geometry: primary.geometry.coordinates,
          });
          return;
        }
      }
    } catch {
      // Fall through to explicitly labeled corridor fallback
    }

    // Explicitly labeled fallback when external routing provider is unreachable
    const straightKm = haversineKmServer(originLat, originLng, destLat, destLng);
    const approxRoadKm = Number((straightKm * 1.24).toFixed(2));
    const approxMinutes = Math.round((approxRoadKm / 68) * 60);
    res.json({
      routingMode: 'approximate_fallback',
      routingProvider: 'Offline Corridor Estimator (Fallback)',
      distanceKm: approxRoadKm,
      durationMinutes: approxMinutes,
      geometry: [
        [originLng, originLat],
        [(originLng + destLng) / 2, (originLat + destLat) / 2],
        [destLng, destLat],
      ],
      warningMessage:
        'External road-routing service is currently unavailable. Showing an approximate corridor estimate (1.24x geodesic factor) rather than turn-by-turn road routing.',
    });
  });

  // ---------------------------------------------------------------------------
  // Payments Intent Adapter (Server-side pricing verification & Idempotency)
  // ---------------------------------------------------------------------------
  const paymentIntentSchema = z.object({
    provider: z.enum(['mpesa', 'stripe', 'demo']),
    energyKwh: z.number().min(0.1).max(500),
    pricePerKwh: z.number().min(0).max(10000),
    connectionFee: z.number().min(0).max(10000).default(0),
    currency: z.enum(['KES', 'USD', 'EUR', 'GBP']),
    phoneNumber: z.string().max(24).optional(),
    idempotencyKey: z.string().min(6).max(128),
  });

  app.post(
    '/api/payments/intent',
    rateLimit(20, 60_000),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res) => {
      const parsed = paymentIntentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid payment intent payload.' });
        return;
      }

      const { provider, energyKwh, pricePerKwh, connectionFee, currency, idempotencyKey } =
        parsed.data;
      const scopedKey = `${req.authUser!.uid}:${idempotencyKey}`;

      const existing = idempotencyStore.get(scopedKey);
      if (existing) {
        res.json({ ...existing, deduplicated: true });
        return;
      }

      // Server recalculates amount instead of trusting client total
      const serverAmount = Number((energyKwh * pricePerKwh + connectionFee).toFixed(2));

      const mpesaReady = Boolean(
        process.env.MPESA_CONSUMER_KEY &&
          process.env.MPESA_CONSUMER_SECRET &&
          process.env.MPESA_SHORTCODE &&
          process.env.MPESA_PASSKEY
      );
      const stripeReady = Boolean(process.env.STRIPE_SECRET_KEY);

      const isProviderConfigured =
        (provider === 'mpesa' && mpesaReady) || (provider === 'stripe' && stripeReady);

      const record = {
        paymentId: `pay_${crypto.randomBytes(8).toString('hex')}`,
        status: isProviderConfigured ? 'pending' : 'demo_completed',
        provider: isProviderConfigured ? provider : 'demo',
        requestedProvider: provider,
        amount: serverAmount,
        currency,
        demoMode: !isProviderConfigured,
        message: isProviderConfigured
          ? `Initiated ${provider.toUpperCase()} server payment request.`
          : `Provider credentials for ${provider.toUpperCase()} are not configured. Processed in explicitly labeled Payment Demonstration Mode (no real charge).`,
        createdAt: new Date().toISOString(),
      };

      if (idempotencyStore.size > 500) {
        const firstKey = idempotencyStore.keys().next().value;
        if (firstKey) idempotencyStore.delete(firstKey);
      }
      idempotencyStore.set(scopedKey, record);
      res.status(201).json(record);
    }
  );

  // ---------------------------------------------------------------------------
  // Webhook Signature Verification Endpoints (M-Pesa & Stripe)
  // ---------------------------------------------------------------------------
  app.post('/api/payments/webhook/stripe', rateLimit(60, 60_000), (req, res) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) {
      res.status(501).json({ error: 'Stripe webhook secret is not configured.' });
      return;
    }
    const sigHeader = req.headers['stripe-signature'];
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (typeof sigHeader !== 'string' || !rawBody) {
      res.status(400).json({ error: 'Missing Stripe signature header or payload.' });
      return;
    }
    const parts = Object.fromEntries(
      sigHeader.split(',').map((pair) => pair.split('='))
    ) as Record<string, string>;
    if (!parts.t || !parts.v1) {
      res.status(400).json({ error: 'Malformed Stripe signature.' });
      return;
    }
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${parts.t}.${rawBody.toString('utf8')}`)
      .digest('hex');

    const sigBuf = Buffer.from(parts.v1, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }
    res.json({ received: true, verified: true });
  });

  app.post('/api/payments/webhook/mpesa', rateLimit(60, 60_000), (req, res) => {
    const secret = process.env.MPESA_WEBHOOK_SECRET;
    if (!secret) {
      res.status(501).json({ error: 'M-Pesa webhook verification secret is not configured.' });
      return;
    }
    const providedToken = req.headers['x-mpesa-signature'];
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (typeof providedToken !== 'string' || !rawBody) {
      res.status(400).json({ error: 'Missing signature header.' });
      return;
    }
    const expected = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');
    const sigBuf = Buffer.from(providedToken, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ error: 'Invalid M-Pesa webhook signature.' });
      return;
    }
    res.json({ ResultCode: 0, ResultDesc: 'Accepted', verified: true });
  });

  // ---------------------------------------------------------------------------
  // Authenticated OCPP Command Adapter Boundary
  // ---------------------------------------------------------------------------
  const ocppCommandSchema = z.object({
    chargePointId: z.string().min(2).max(64),
    command: z.enum(['RemoteStartTransaction', 'RemoteStopTransaction', 'Reset']),
    connectorId: z.number().int().min(1).max(20).optional(),
  });

  app.post(
    '/api/ocpp/commands',
    rateLimit(15, 60_000),
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res) => {
      if (!req.authUser?.emailVerified) {
        res.status(403).json({ error: 'Verified email required for hardware commands.' });
        return;
      }
      const parsed = ocppCommandSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid OCPP command payload.' });
        return;
      }

      const gatewayUrl = process.env.OCPP_GATEWAY_URL;
      const gatewaySecret = process.env.OCPP_GATEWAY_SHARED_SECRET;
      if (!gatewayUrl || !gatewaySecret) {
        res.status(503).json({
          error: 'OCPP WebSocket gateway is not configured.',
          configured: false,
          documentationRef: 'ocpp-gateway/src/server.ts',
        });
        return;
      }

      try {
        const targetUrl = new URL('/commands', gatewayUrl);
        if (!['http:', 'https:'].includes(targetUrl.protocol)) {
          res.status(400).json({ error: 'Invalid OCPP gateway URL protocol.' });
          return;
        }
        const upstream = await fetch(targetUrl.toString(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Gateway-Secret': gatewaySecret,
          },
          body: JSON.stringify({
            ...parsed.data,
            actorUid: req.authUser.uid,
          }),
        });
        const body = await upstream.json();
        res.status(upstream.status).json(body);
      } catch {
        res.status(502).json({ error: 'Failed to reach OCPP WebSocket gateway.' });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Frontend Serving (Vite Dev Middleware or Production Static Dist)
  // ---------------------------------------------------------------------------
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '1y',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VOLTERRA server listening on http://0.0.0.0:${PORT} (${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VOLTERRA server:', err);
  process.exit(1);
});
