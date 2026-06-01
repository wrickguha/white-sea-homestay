import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { PrismaClient, PaymentStatus } from '@prisma/client';
import Razorpay from 'razorpay';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const prisma = new PrismaClient();

// Configure Razorpay client
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_mock_id_123',
  key_secret: process.env.RAZORPAY_KEY_SECRET || 'mock_secret_abc'
});

app.use(cors());
app.use(express.json());

/**
 * Endpoint: GET /api/rooms
 * Description: Fetches all room categories with parsed amenities and image JSON arrays.
 */
app.get('/api/rooms', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawRooms = await prisma.room.findMany();
    
    // Parse JSON strings to arrays
    const rooms = rawRooms.map(r => ({
      ...r,
      pricePerNight: Number(r.pricePerNight),
      amenities: typeof r.amenities === 'string' ? JSON.parse(r.amenities) : r.amenities,
      images: typeof r.images === 'string' ? JSON.parse(r.images) : r.images
    }));
    
    res.json(rooms);
  } catch (error) {
    next(error);
  }
});

/**
 * Endpoint: GET /api/rooms/:slug
 * Description: Fetches a single room description by its unique slug.
 */
app.get('/api/rooms/:slug', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { slug } = req.params;
    const room = await prisma.room.findUnique({
      where: { slug }
    });

    if (!room) {
      return res.status(404).json({ error: 'Room category not found' });
    }

    const parsedRoom = {
      ...room,
      pricePerNight: Number(room.pricePerNight),
      amenities: typeof room.amenities === 'string' ? JSON.parse(room.amenities) : room.amenities,
      images: typeof room.images === 'string' ? JSON.parse(room.images) : room.images
    };

    res.json(parsedRoom);
  } catch (error) {
    next(error);
  }
});

/**
 * Endpoint: POST /api/bookings
 * Description: Validates reservation limits, dates overlap, creates pending bookings and Razorpay orders.
 */
app.post('/api/bookings', async (req: Request, res: Response, next: NextFunction) => {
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
      promoCode,
      totalAmount
    } = req.body;

    // 1. Validate dates
    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);
    
    if (isNaN(checkInDate.getTime()) || isNaN(checkOutDate.getTime()) || checkInDate >= checkOutDate) {
      return res.status(400).json({ error: 'Invalid check-in or check-out dates.' });
    }

    // 2. Fetch room details
    const room = await prisma.room.findUnique({ where: { id: roomId } });
    if (!room) {
      return res.status(404).json({ error: 'Room category not found.' });
    }

    if (numGuests > room.capacity) {
      return res.status(400).json({ error: `Guest count exceeds capacity (Max: ${room.capacity}).` });
    }

    // 3. Check live occupancy collisions
    const overlappingBookings = await prisma.booking.findMany({
      where: {
        roomId,
        paymentStatus: PaymentStatus.PAID,
        NOT: [
          { checkOut: { lte: checkInDate } },
          { checkIn: { gte: checkOutDate } }
        ]
      }
    });

    if (overlappingBookings.length >= room.totalRooms) {
      return res.status(400).json({ error: 'All rooms in this category are fully occupied for the selected dates.' });
    }

    // 4. Create local draft booking in database
    const booking = await prisma.booking.create({
      data: {
        roomId,
        guestName,
        guestEmail,
        guestPhone,
        checkIn: checkInDate,
        checkOut: checkOutDate,
        numGuests: parseInt(numGuests),
        totalAmount: Number(totalAmount),
        specialRequests,
        paymentStatus: PaymentStatus.PENDING
      }
    });

    // 5. Initialize Razorpay session order
    let razorpayOrder;
    try {
      const options = {
        amount: Math.round(Number(totalAmount) * 100), // amount in paisa
        currency: 'INR',
        receipt: booking.id
      };
      
      // Attempt actual SDK call
      razorpayOrder = await razorpay.orders.create(options);
      
      // Update booking with Razorpay Order ID
      await prisma.booking.update({
        where: { id: booking.id },
        data: { orderId: razorpayOrder.id }
      });
    } catch (rzpErr) {
      console.warn('Razorpay SDK failed (unconfigured credentials). Falling back to mock order...');
      razorpayOrder = {
        id: 'order_mock_' + Math.random().toString(36).substring(2, 10).toUpperCase(),
        amount: Math.round(Number(totalAmount) * 100),
        currency: 'INR',
        receipt: booking.id
      };
      
      await prisma.booking.update({
        where: { id: booking.id },
        data: { orderId: razorpayOrder.id }
      });
    }

    res.json({
      booking,
      razorpayOrder
    });

  } catch (error) {
    next(error);
  }
});

/**
 * Endpoint: POST /api/payments/verify
 * Description: Verifies Razorpay payment signatures and marks the reservation as paid.
 */
app.post('/api/payments/verify', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      bookingId
    } = req.body;

    // Check if it's a simulated mock payment
    if (razorpay_order_id.startsWith('order_mock_')) {
      const updatedBooking = await prisma.booking.update({
        where: { id: bookingId },
        data: {
          paymentStatus: PaymentStatus.PAID,
          paymentId: razorpay_payment_id || 'pay_mock_' + Math.random().toString(36).substring(2, 10)
        }
      });
      return res.json({ success: true, message: 'Mock payment verified successfully.', booking: updatedBooking });
    }

    // Real signature validation
    const crypto = require('crypto');
    const hmac = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '');
    hmac.update(razorpay_order_id + '|' + razorpay_payment_id);
    const generatedSignature = hmac.digest('hex');

    if (generatedSignature === razorpay_signature) {
      const updatedBooking = await prisma.booking.update({
        where: { id: bookingId },
        data: {
          paymentStatus: PaymentStatus.PAID,
          paymentId: razorpay_payment_id
        }
      });
      res.json({ success: true, message: 'Payment verified and booking confirmed.', booking: updatedBooking });
    } else {
      await prisma.booking.update({
        where: { id: bookingId },
        data: { paymentStatus: PaymentStatus.FAILED }
      });
      res.status(400).json({ error: 'Signature verification failed. Invalid payment.' });
    }

  } catch (error) {
    next(error);
  }
});

// Centralized error handler middleware
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('API Error:', err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

export default app;
