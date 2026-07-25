/**
 * In-memory mock inventory for Lumina Stay.
 * Horizon: next 60 days from "today" (server local date).
 */

const ROOM_TYPES = [
  {
    id: "std-01",
    name: "Standard Harbor",
    type: "Standard",
    description:
      "Light-filled queen room with linen bedding, rainfall shower, and city harbor views. Ideal for solo travelers or couples.",
    basePrice: 189,
    currency: "USD",
    maxGuests: 2,
    amenities: ["Wi-Fi", "Smart TV", "Rainfall shower", "Nespresso", "Blackout curtains"],
    image: "/assets/rooms/standard.svg",
    sizeSqFt: 280,
    bed: "1 Queen",
  },
  {
    id: "dlx-01",
    name: "Deluxe Ember",
    type: "Deluxe",
    description:
      "Spacious king suite with private balcony, soaking tub, and complimentary evening turndown. Soft coastal palette throughout.",
    basePrice: 279,
    currency: "USD",
    maxGuests: 3,
    amenities: ["Wi-Fi", "Balcony", "Soaking tub", "Mini bar", "Work desk", "Bathrobes"],
    image: "/assets/rooms/deluxe.svg",
    sizeSqFt: 420,
    bed: "1 King",
  },
  {
    id: "ste-01",
    name: "Lumina Suite",
    type: "Suite",
    description:
      "Separate living room, walk-in closet, and champagne welcome. Our signature stay for celebrations and long weekends.",
    basePrice: 449,
    currency: "USD",
    maxGuests: 4,
    amenities: [
      "Wi-Fi",
      "Living room",
      "Walk-in closet",
      "Champagne welcome",
      "Priority check-in",
      "Ocean-facing terrace",
    ],
    image: "/assets/rooms/suite.svg",
    sizeSqFt: 680,
    bed: "1 King + sofa bed",
  },
  {
    id: "ocn-01",
    name: "Ocean View Pavilion",
    type: "Ocean View",
    description:
      "Floor-to-ceiling glass, private daybed, and direct sightlines to the water. The room agents recommend for honeymoons.",
    basePrice: 359,
    currency: "USD",
    maxGuests: 2,
    amenities: ["Wi-Fi", "Ocean view", "Daybed", "Bluetooth speaker", "Yoga mat", "Sunset terrace access"],
    image: "/assets/rooms/ocean.svg",
    sizeSqFt: 390,
    bed: "1 King",
  },
];

/** Sparse sold-out blocks for realism (roomId → array of YYYY-MM-DD that are unavailable). */
const SOLD_OUT = {
  "std-01": [],
  "dlx-01": [],
  "ste-01": [],
  "ocn-01": [],
};

function toISODate(d) {
  return d.toISOString().slice(0, 10);
}

function parseDate(str) {
  const d = new Date(`${str}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function nightsBetween(checkIn, checkOut) {
  const a = parseDate(checkIn);
  const b = parseDate(checkOut);
  if (!a || !b) return 0;
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

function eachNight(checkIn, checkOut) {
  const nights = [];
  const start = parseDate(checkIn);
  const end = parseDate(checkOut);
  if (!start || !end) return nights;
  const cur = new Date(start);
  while (cur < end) {
    nights.push(toISODate(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return nights;
}

function seedSoldOut() {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  // Mark a few weekend nights sold out on premium rooms
  for (let i = 0; i < 60; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() + i);
    const iso = toISODate(d);
    const dow = d.getDay();
    if (dow === 5 || dow === 6) {
      if (i % 7 === 0) SOLD_OUT["ste-01"].push(iso);
      if (i % 11 === 0) SOLD_OUT["ocn-01"].push(iso);
    }
    if (i % 13 === 3) SOLD_OUT["dlx-01"].push(iso);
  }
}

seedSoldOut();

export function getHorizon() {
  const start = new Date();
  start.setHours(12, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 60);
  return { start: toISODate(start), end: toISODate(end) };
}

export function validateDateRange(checkIn, checkOut) {
  if (!checkIn || !checkOut) {
    return { ok: false, message: "checkIn and checkOut are required (YYYY-MM-DD)." };
  }
  const a = parseDate(checkIn);
  const b = parseDate(checkOut);
  if (!a || !b) {
    return { ok: false, message: "Invalid date format. Use YYYY-MM-DD." };
  }
  if (b <= a) {
    return { ok: false, message: "checkOut must be after checkIn." };
  }
  const { start, end } = getHorizon();
  if (checkIn < start || checkOut > end) {
    return {
      ok: false,
      message: `Dates must fall within mock inventory horizon ${start} → ${end}.`,
    };
  }
  const nights = nightsBetween(checkIn, checkOut);
  if (nights > 14) {
    return { ok: false, message: "Demo supports stays of 14 nights or fewer." };
  }
  return { ok: true, nights };
}

function isRoomAvailable(roomId, checkIn, checkOut) {
  const nights = eachNight(checkIn, checkOut);
  const blocked = new Set(SOLD_OUT[roomId] || []);
  return nights.every((n) => !blocked.has(n));
}

function seasonalMultiplier(checkIn) {
  const d = parseDate(checkIn);
  if (!d) return 1;
  const month = d.getMonth();
  // Summer / holiday bump
  if (month >= 5 && month <= 7) return 1.18;
  if (month === 11 || month === 0) return 1.12;
  return 1;
}

/**
 * Dense availability payload for the "Before" REST experience.
 */
export function getAvailability(checkIn, checkOut) {
  const validation = validateDateRange(checkIn, checkOut);
  if (!validation.ok) {
    return { error: true, message: validation.message };
  }

  const nights = validation.nights;
  const mult = seasonalMultiplier(checkIn);
  const taxRate = 0.125;
  const resortFeePerNight = 35;

  const rooms = ROOM_TYPES.map((room) => {
    const available = isRoomAvailable(room.id, checkIn, checkOut);
    const nightlyRate = Math.round(room.basePrice * mult);
    const subtotal = nightlyRate * nights;
    const resortFees = resortFeePerNight * nights;
    const taxes = Math.round((subtotal + resortFees) * taxRate * 100) / 100;
    const total = Math.round((subtotal + resortFees + taxes) * 100) / 100;

    return {
      roomId: room.id,
      propertyId: "lumina-stay-main",
      propertyName: "Lumina Stay Boutique Hotel",
      name: room.name,
      roomType: room.type,
      description: room.description,
      bedConfiguration: room.bed,
      sizeSqFt: room.sizeSqFt,
      maxOccupancy: room.maxGuests,
      currency: room.currency,
      ratePlan: {
        code: available ? "BAR-FLEX" : "UNAVAILABLE",
        name: "Best Available Flexible",
        cancellationPolicy: {
          code: "FREE24",
          description: "Free cancellation until 24 hours before check-in. After that, one night charge.",
          freeCancellationUntilHours: 24,
        },
        mealPlan: "ROOM_ONLY",
      },
      pricing: {
        nightlyRate,
        nights,
        subtotal,
        fees: [
          { code: "RESORT", name: "Resort fee", amount: resortFees, perNight: resortFeePerNight },
        ],
        taxes: [
          { code: "OCC", name: "Occupancy tax", rate: taxRate, amount: taxes },
        ],
        total,
        currency: room.currency,
      },
      amenities: room.amenities.map((a, i) => ({ id: `am-${room.id}-${i}`, name: a })),
      media: [{ type: "image", url: room.image, alt: room.name }],
      availability: {
        status: available ? "AVAILABLE" : "SOLD_OUT",
        inventoryCount: available ? Math.max(1, 4 - (room.basePrice % 3)) : 0,
        checkIn,
        checkOut,
      },
      policies: {
        checkInTime: "15:00",
        checkOutTime: "11:00",
        pets: false,
        smoking: false,
      },
      meta: {
        generatedAt: new Date().toISOString(),
        source: "lumina-mock-inventory-v1",
      },
    };
  });

  return {
    property: {
      id: "lumina-stay-main",
      name: "Lumina Stay Boutique Hotel",
      timezone: "America/Los_Angeles",
      address: {
        line1: "128 Beacon Lane",
        city: "Carmel-by-the-Sea",
        region: "CA",
        postalCode: "93921",
        country: "US",
      },
      starRating: 4.5,
      contact: { phone: "+1-831-555-0142", email: "stay@luminastay.demo" },
    },
    search: {
      checkIn,
      checkOut,
      nights,
      adults: null,
      children: null,
      currency: "USD",
    },
    rooms,
    pagination: { page: 1, pageSize: rooms.length, total: rooms.length },
    warnings: [
      "This is mock inventory for demonstration only. No real reservation is created.",
    ],
  };
}

export function getRoomById(roomId) {
  return ROOM_TYPES.find((r) => r.id === roomId) || null;
}

export function listRoomTypes() {
  return ROOM_TYPES.map((r) => ({ ...r }));
}

export function filterRooms(checkIn, checkOut, { guests, roomPreference } = {}) {
  const payload = getAvailability(checkIn, checkOut);
  if (payload.error) return payload;

  let rooms = payload.rooms.filter((r) => r.availability.status === "AVAILABLE");

  if (guests && Number(guests) > 0) {
    rooms = rooms.filter((r) => r.maxOccupancy >= Number(guests));
  }

  if (roomPreference) {
    const pref = String(roomPreference).toLowerCase();
    const tokens = pref.split(/[\s,/|-]+/).filter((t) => t.length > 2);
    const scored = rooms.map((r) => {
      const hay = `${r.name} ${r.roomType} ${r.description} ${r.amenities.map((a) => a.name).join(" ")}`.toLowerCase();
      let score = 0;
      if (hay.includes(pref)) score += 5;
      for (const t of tokens) {
        if (hay.includes(t)) score += 3;
      }
      if (pref.includes("ocean") && hay.includes("ocean")) score += 8;
      if (pref.includes("suite") && hay.includes("suite")) score += 8;
      if (pref.includes("deluxe") && hay.includes("deluxe")) score += 6;
      if (pref.includes("standard") && hay.includes("standard")) score += 4;
      if (pref.includes("cheap") || pref.includes("budget")) score += 50 - r.pricing.nightlyRate / 10;
      if (pref.includes("luxury") || pref.includes("premium")) score += r.pricing.nightlyRate / 40;
      return { r, score };
    });
    // Prefer matches first; keep others so sold-out preferred types still leave options
    scored.sort((a, b) => b.score - a.score || a.r.pricing.nightlyRate - b.r.pricing.nightlyRate);
    rooms = scored.map((s) => s.r);
  }

  return { ...payload, rooms };
}

export { ROOM_TYPES, nightsBetween, parseDate, toISODate };
