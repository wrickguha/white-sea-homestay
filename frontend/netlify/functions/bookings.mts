import type { Config } from '@netlify/functions';
import { db } from '../../db/index.js';
import { rooms, bookings } from '../../db/schema.js';
import { eq, and, gt, lt } from 'drizzle-orm';
import Razorpay from 'razorpay';

const razorpay = new Razorpay({
  key_id: Netlify.env.get('RAZORPAY_KEY_ID') || 'rzp_test_mock_id_123',
  key_secret: Netlify.env.get('RAZORPAY_KEY_SECRET') || 'mock_secret_abc',
});

export default async (req: Request) => {
  try {
    const {
      roomId,
      guestName,
      guestEmail,
      guestPhone,
      checkIn,
      checkOut,
      numGuests,
      specialRequests,
      totalAmount,
    } = await req.json();

    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);

    if (isNaN(checkInDate.getTime()) || isNaN(checkOutDate.getTime()) || checkInDate >= checkOutDate) {
      return Response.json({ error: 'Invalid check-in or check-out dates.' }, { status: 400 });
    }

    const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      return Response.json({ error: 'Room category not found.' }, { status: 404 });
    }

    if (numGuests > room.capacity) {
      return Response.json({ error: `Guest count exceeds capacity (Max: ${room.capacity}).` }, { status: 400 });
    }

    const overlapping = await db.select().from(bookings).where(
      and(
        eq(bookings.roomId, roomId),
        eq(bookings.paymentStatus, 'PAID'),
        gt(bookings.checkOut, checkInDate),
        lt(bookings.checkIn, checkOutDate),
      )
    );

    if (overlapping.length >= room.totalRooms) {
      return Response.json({ error: 'All rooms in this category are fully occupied for the selected dates.' }, { status: 400 });
    }

    const [booking] = await db.insert(bookings).values({
      roomId,
      guestName,
      guestEmail,
      guestPhone,
      checkIn: checkInDate,
      checkOut: checkOutDate,
      numGuests: parseInt(numGuests),
      totalAmount: String(totalAmount),
      specialRequests: specialRequests || null,
    }).returning();

    let razorpayOrder;
    try {
      razorpayOrder = await razorpay.orders.create({
        amount: Math.round(Number(totalAmount) * 100),
        currency: 'INR',
        receipt: booking.id,
      });

      await db.update(bookings)
        .set({ orderId: razorpayOrder.id, updatedAt: new Date() })
        .where(eq(bookings.id, booking.id));
    } catch {
      razorpayOrder = {
        id: 'order_mock_' + Math.random().toString(36).substring(2, 10).toUpperCase(),
        amount: Math.round(Number(totalAmount) * 100),
        currency: 'INR',
        receipt: booking.id,
      };

      await db.update(bookings)
        .set({ orderId: razorpayOrder.id, updatedAt: new Date() })
        .where(eq(bookings.id, booking.id));
    }

    return Response.json({ booking, razorpayOrder }, { status: 201 });
  } catch (error) {
    console.error('Booking error:', error);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
};

export const config: Config = {
  path: '/api/bookings',
  method: 'POST',
};
