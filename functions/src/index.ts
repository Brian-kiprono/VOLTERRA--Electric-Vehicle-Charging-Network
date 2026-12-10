import crypto from 'node:crypto';
import * as admin from 'firebase-admin';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';

admin.initializeApp();

function getDb() {
  const databaseId = process.env.FIRESTORE_DATABASE_ID;
  return databaseId ? admin.firestore(databaseId) : admin.firestore();
}

/**
 * Atomic connector reservation creation using a Firestore Transaction
 * to prevent double-booking on the same connector and overlapping window.
 */
export const createAtomicReservation = onCall(async (request) => {
  if (!request.auth || !request.auth.token.email_verified) {
    throw new HttpsError('unauthenticated', 'Verified authentication is required to reserve a connector.');
  }

  const { stationId, connectorId, connectorStandard, startTime, endTime } = request.data as {
    stationId?: string;
    connectorId?: string;
    connectorStandard?: string;
    startTime?: string;
    endTime?: string;
  };

  if (!stationId || !connectorId || !connectorStandard || !startTime || !endTime) {
    throw new HttpsError('invalid-argument', 'Missing required reservation fields.');
  }

  const db = getDb();
  const userId = request.auth.uid;

  return db.runTransaction(async (tx) => {
    const stationRef = db.collection('stations').doc(stationId);
    const stationSnap = await tx.get(stationRef);
    if (!stationSnap.exists) {
      throw new HttpsError('not-found', 'Charging station not found.');
    }
    const station = stationSnap.data()!;
    if (!station.supportsReservations) {
      throw new HttpsError('failed-precondition', 'This station does not support connector reservations.');
    }

    // Check overlapping confirmed/active reservations on this connector
    const conflictsSnap = await tx.get(
      db
        .collection('reservations')
        .where('connectorId', '==', connectorId)
        .where('status', 'in', ['confirmed', 'active'])
        .limit(10)
    );

    const reqStart = new Date(startTime).getTime();
    const reqEnd = new Date(endTime).getTime();
    if (!Number.isFinite(reqStart) || !Number.isFinite(reqEnd) || reqEnd <= reqStart) {
      throw new HttpsError('invalid-argument', 'Invalid reservation time window.');
    }

    for (const docSnap of conflictsSnap.docs) {
      const existing = docSnap.data();
      const exStart = new Date(existing.startTime).getTime();
      const exEnd = new Date(existing.endTime).getTime();
      if (reqStart < exEnd && reqEnd > exStart) {
        throw new HttpsError('already-exists', 'Connector is already reserved for the selected window.');
      }
    }

    const reservationId = `res_${crypto.randomBytes(8).toString('hex')}`;
    const now = admin.firestore.FieldValue.serverTimestamp();
    const reservationFee = station.currency === 'KES' ? 100 : 1;

    tx.set(db.collection('reservations').doc(reservationId), {
      id: reservationId,
      userId,
      stationId,
      stationName: station.name,
      connectorId,
      connectorStandard,
      startTime,
      endTime,
      reservationFee,
      currency: station.currency || 'KES',
      status: 'confirmed',
      createdAt: now,
      updatedAt: now,
    });

    return { reservationId, status: 'confirmed', reservationFee, currency: station.currency || 'KES' };
  });
});

/**
 * Safaricom Daraja M-Pesa STK Push initiation (requires server secrets).
 */
export const initiateMpesaStkPush = onCall(async (request) => {
  if (!request.auth || !request.auth.token.email_verified) {
    throw new HttpsError('unauthenticated', 'Verified authentication required.');
  }

  const consumerKey = process.env.MPESA_CONSUMER_KEY;
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
  const shortcode = process.env.MPESA_SHORTCODE;
  const passkey = process.env.MPESA_PASSKEY;

  if (!consumerKey || !consumerSecret || !shortcode || !passkey) {
    return {
      configured: false,
      mode: 'demonstration',
      message: 'Safaricom Daraja credentials are not configured in Cloud Functions secrets.',
    };
  }

  // Production Daraja OAuth + STK Push call would run here using fetch()
  return {
    configured: true,
    mode: process.env.MPESA_ENVIRONMENT || 'sandbox',
    message: 'Daraja STK Push adapter ready.',
  };
});

/**
 * M-Pesa Daraja Callback Webhook Receiver.
 */
export const mpesaWebhook = onRequest(async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).send('Method Not Allowed');
    return;
  }
  const secret = process.env.MPESA_WEBHOOK_SECRET;
  if (!secret) {
    res.status(501).json({ error: 'Webhook secret not configured' });
    return;
  }
  const provided = req.headers['x-mpesa-signature'];
  const expected = crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(req.body))
    .digest('hex');

  if (typeof provided !== 'string' || provided !== expected) {
    res.status(401).json({ error: 'Invalid webhook signature' });
    return;
  }
  res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
});

/**
 * Server-side role assignment (Admin only).
 */
export const setUserRole = onCall(async (request) => {
  if (!request.auth || !request.auth.token.email_verified) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }

  const db = getDb();
  const callerAdminDoc = await db.collection('admins').doc(request.auth.uid).get();
  if (!callerAdminDoc.exists) {
    throw new HttpsError('permission-denied', 'Administrator privileges required.');
  }

  const { targetUid, role } = request.data as { targetUid?: string; role?: string };
  if (!targetUid || !role || !['driver', 'owner', 'operator', 'admin'].includes(role)) {
    throw new HttpsError('invalid-argument', 'Invalid targetUid or role.');
  }

  await db.runTransaction(async (tx) => {
    const userRef = db.collection('users').doc(targetUid);
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) {
      throw new HttpsError('not-found', 'User account not found.');
    }

    tx.update(userRef, {
      role,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    if (role === 'admin') {
      tx.set(db.collection('admins').doc(targetUid), {
        uid: targetUid,
        email: userSnap.data()!.email,
        grantedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    } else {
      tx.delete(db.collection('admins').doc(targetUid));
    }

    const logId = `aud_${crypto.randomBytes(8).toString('hex')}`;
    tx.set(db.collection('auditLogs').doc(logId), {
      id: logId,
      actorUid: request.auth!.uid,
      action: `ROLE_UPDATED_TO_${role.toUpperCase()}`,
      targetCollection: 'users',
      targetId: targetUid,
      summary: `Updated user ${targetUid} role to ${role}`,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  });

  return { success: true, targetUid, role };
});
