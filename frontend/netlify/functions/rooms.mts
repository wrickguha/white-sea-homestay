import type { Config, Context } from '@netlify/functions';
import { db } from '../../db/index.js';
import { rooms } from '../../db/schema.js';
import { eq } from 'drizzle-orm';

export default async (_req: Request, context: Context) => {
  try {
    const { slug } = context.params;

    if (slug) {
      const [room] = await db.select().from(rooms).where(eq(rooms.slug, slug));
      if (!room) {
        return Response.json({ error: 'Room category not found' }, { status: 404 });
      }
      return Response.json({ ...room, pricePerNight: Number(room.pricePerNight) });
    }

    const allRooms = await db.select().from(rooms);
    return Response.json(allRooms.map(r => ({ ...r, pricePerNight: Number(r.pricePerNight) })));
  } catch (error) {
    console.error('Error fetching rooms:', error);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
};

export const config: Config = {
  path: ['/api/rooms', '/api/rooms/:slug'],
  method: 'GET',
};
