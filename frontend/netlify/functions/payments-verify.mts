import type { Config } from '@netlify/functions';
import { db } from '../../db/index.js';
import { bookings } from '../../db/schema.js';
import { eq } from 'drizzle-orm';
import crypto from 'crypto';

export default async (req: Request) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      bookingId,
    } = await req.json();

    if (razorpay_order_id.startsWith('order_mock_')) {
      const [updated] = await db.update(bookings)
        .set({
          paymentStatus: 'PAID',
          paymentId: razorpay_payment_id || 'pay_mock_' + Math.random().toString(36).substring(2, 10),
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, bookingId))
        .returning();

      return Response.json({ success: true, message: 'Mock payment verified successfully.', booking: updated });
    }

    const hmac = crypto.createHmac('sha256', Netlify.env.get('RAZORPAY_KEY_SECRET') || '');
    hmac.update(razorpay_order_id + '|' + razorpay_payment_id);
    const generatedSignature = hmac.digest('hex');

    if (generatedSignature === razorpay_signature) {
      const [updated] = await db.update(bookings)
        .set({ paymentStatus: 'PAID', paymentId: razorpay_payment_id, updatedAt: new Date() })
        .where(eq(bookings.id, bookingId))
        .returning();

      return Response.json({ success: true, message: 'Payment verified and booking confirmed.', booking: updated });
    }

    await db.update(bookings)
      .set({ paymentStatus: 'FAILED', updatedAt: new Date() })
      .where(eq(bookings.id, bookingId));

    return Response.json({ error: 'Signature verification failed. Invalid payment.' }, { status: 400 });
  } catch (error) {
    console.error('Payment verify error:', error);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
};

export const config: Config = {
  path: '/api/payments/verify',
  method: 'POST',
};
