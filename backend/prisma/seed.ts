import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Clear existing bookings and rooms to avoid duplication errors on re-run
  await prisma.booking.deleteMany({});
  await prisma.room.deleteMany({});

  const rooms = [
    {
      name: "Pine View Suite",
      slug: "pine-view-suite",
      description: "A sanctuary of luxury nestled high above the forest floor. The Pine View Suite features expansive glass walls offering uninterrupted views of the Dowhill pine forests, a private wooden deck, a cozy fireplace, and an elegant stone bathroom. Ideal for couples seeking a tranquil mountain retreat.",
      capacity: 2,
      pricePerNight: 6500.00,
      amenities: [
        "Himalayan Pine Forest View",
        "Private Balcony & Deck",
        "Stone Fireplace",
        "King-size Luxury Bed",
        "High-speed Wi-Fi",
        "Organic Mountain Teas & Coffee Station",
        "Premium Bathrobes & Toiletries"
      ],
      images: [
        "/assets/images/rooms/pine-suite-1.jpg",
        "/assets/images/rooms/pine-suite-2.jpg"
      ],
      viewType: "Pine Forest & Valley View",
      totalRooms: 2
    },
    {
      name: "Misty Attic Room",
      slug: "misty-attic-room",
      description: "Perched at the highest peak of the homestay, the Misty Attic is a dream come true for nature lovers and stargazers. It features a sloping wooden roof with large skylight windows, letting you watch the morning mist roll in and fall asleep under a canopy of stars. Features premium cozy linens and cabin aesthetics.",
      capacity: 2,
      pricePerNight: 5500.00,
      amenities: [
        "Glass Skylight Ceiling",
        "360° Mountain Mist Views",
        "Premium Floor Cushion Seating",
        "Queen-size Plush Bed",
        "Wi-Fi",
        "Fresh Local Orchids Display",
        "Cozy Room Heater"
      ],
      images: [
        "/assets/images/rooms/attic-1.jpg",
        "/assets/images/rooms/attic-2.jpg"
      ],
      viewType: "Himalayan Peak & Skylight View",
      totalRooms: 1
    },
    {
      name: "Forest Canopy Cottage",
      slug: "forest-canopy-cottage",
      description: "A spacious, private wooden cottage designed for families or small groups. Tucked away under giant old pine trees, it offers absolute seclusion, a large dining area, an outdoor bonfire sit-out, and two master bedrooms with attached modern bathrooms. Experience the raw sounds of nature in absolute comfort.",
      capacity: 4,
      pricePerNight: 9500.00,
      amenities: [
        "Private Forest Garden",
        "Outdoor Fire Pit & Seating",
        "Two Luxury Master Beds",
        "Spacious Living & Dining Area",
        "Kitchenette with Microwave & Kettle",
        "High-speed Wi-Fi",
        "Complimentary Evening Snacks"
      ],
      images: [
        "/assets/images/rooms/cottage-1.jpg",
        "/assets/images/rooms/cottage-2.jpg"
      ],
      viewType: "Deep Pine Forest View",
      totalRooms: 1
    }
  ];

  for (const room of rooms) {
    await prisma.room.create({
      data: {
        name: room.name,
        slug: room.slug,
        description: room.description,
        capacity: room.capacity,
        pricePerNight: room.pricePerNight,
        amenities: JSON.stringify(room.amenities),
        images: JSON.stringify(room.images),
        viewType: room.viewType,
        totalRooms: room.totalRooms
      }
    });
  }

  console.log("Database successfully seeded with luxury rooms!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
