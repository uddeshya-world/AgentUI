/**
 * A2UI v0.9-shaped message builders for Lumina Stay.
 * Deterministic templates — schema-stable for DevTools inspection.
 */

const CATALOG_ID = "https://a2ui.org/specification/v0_9_1/catalogs/basic/catalog.json";
const SURFACE_ID = "lumina-booking";
const A2UI_VERSION = "v0.9.1";

function msg(body) {
  return { version: A2UI_VERSION, ...body };
}

export function createSurfaceMessages() {
  return [
    msg({
      createSurface: {
        surfaceId: SURFACE_ID,
        catalogId: CATALOG_ID,
      },
    }),
  ];
}

/**
 * Date search surface
 */
export function generateSearchSurface({ checkIn = "", checkOut = "", guests = 2, message } = {}) {
  const components = [
    {
      id: "root",
      component: "Column",
      children: ["header", "subhead", "form-card", "hint"],
      gap: "md",
    },
    {
      id: "header",
      component: "Text",
      text: "Book your stay at Lumina",
      variant: "h1",
    },
    {
      id: "subhead",
      component: "Text",
      text:
        message ||
        "Agent-native booking surface. Choose dates — we render interactive UI instead of raw JSON.",
      variant: "body",
    },
    {
      id: "form-card",
      component: "Card",
      child: "form-col",
    },
    {
      id: "form-col",
      component: "Column",
      children: ["checkin", "checkout", "guests-label", "search-btn"],
      gap: "sm",
    },
    {
      id: "checkin",
      component: "DateTimeInput",
      label: "Check-in",
      value: { path: "/booking/checkIn" },
      enableDate: true,
      enableTime: false,
    },
    {
      id: "checkout",
      component: "DateTimeInput",
      label: "Check-out",
      value: { path: "/booking/checkOut" },
      enableDate: true,
      enableTime: false,
    },
    {
      id: "guests-label",
      component: "Text",
      text: `Guests: ${guests}`,
      variant: "caption",
    },
    {
      id: "search-text",
      component: "Text",
      text: "Find rooms",
    },
    {
      id: "search-btn",
      component: "Button",
      child: "search-text",
      variant: "primary",
      action: { event: { name: "search_rooms" } },
    },
    {
      id: "hint",
      component: "Text",
      text: "Tip: try a natural language prompt like “Ocean view this weekend for 2”.",
      variant: "caption",
    },
  ];

  return [
    ...createSurfaceMessages(),
    msg({
      updateComponents: {
        surfaceId: SURFACE_ID,
        components,
      },
    }),
    msg({
      updateDataModel: {
        surfaceId: SURFACE_ID,
        path: "/booking",
        value: {
          checkIn: checkIn || "",
          checkOut: checkOut || "",
          guests: guests || 2,
          selectedRoomId: null,
        },
      },
    }),
  ];
}

/**
 * Room results carousel as A2UI cards
 */
export function generateResultsSurface({ checkIn, checkOut, guests = 2, rooms, summary }) {
  const roomCardIds = rooms.map((r) => `room-card-${r.roomId}`);
  const components = [
    {
      id: "root",
      component: "Column",
      children: ["header", "summary", "dates-row", "carousel", "back-btn"],
      gap: "md",
    },
    {
      id: "header",
      component: "Text",
      text: "Available rooms",
      variant: "h1",
    },
    {
      id: "summary",
      component: "Text",
      text: summary || `${rooms.length} option${rooms.length === 1 ? "" : "s"} for your stay`,
      variant: "body",
    },
    {
      id: "dates-row",
      component: "Text",
      text: `${checkIn} → ${checkOut} · ${guests} guest${guests === 1 ? "" : "s"}`,
      variant: "caption",
    },
    {
      id: "carousel",
      component: "Row",
      children: roomCardIds,
      gap: "md",
      scroll: "horizontal",
    },
  ];

  for (const room of rooms) {
    const id = room.roomId;
    const cardId = `room-card-${id}`;
    const colId = `room-col-${id}`;
    const imgId = `room-img-${id}`;
    const titleId = `room-title-${id}`;
    const priceId = `room-price-${id}`;
    const amId = `room-am-${id}`;
    const btnTextId = `room-btn-text-${id}`;
    const btnId = `room-btn-${id}`;

    components.push(
      {
        id: cardId,
        component: "Card",
        child: colId,
      },
      {
        id: colId,
        component: "Column",
        children: [imgId, titleId, priceId, amId, btnId],
        gap: "sm",
      },
      {
        id: imgId,
        component: "Image",
        url: room.media?.[0]?.url || room.image || "/assets/rooms/standard.svg",
        alt: room.name,
      },
      {
        id: titleId,
        component: "Text",
        text: room.name,
        variant: "h2",
      },
      {
        id: priceId,
        component: "Text",
        text: `$${room.pricing.nightlyRate}/night · $${room.pricing.total} total`,
        variant: "body",
      },
      {
        id: amId,
        component: "Text",
        text: (room.amenities || []).slice(0, 4).map((a) => a.name || a).join(" · "),
        variant: "caption",
      },
      {
        id: btnTextId,
        component: "Text",
        text: "Select room",
      },
      {
        id: btnId,
        component: "Button",
        child: btnTextId,
        variant: "primary",
        action: {
          event: {
            name: "select_room",
            context: { roomId: id },
          },
        },
      }
    );
  }

  if (rooms.length === 0) {
    components.push({
      id: "empty",
      component: "Text",
      text: "No rooms match those dates. Adjust your stay and try again.",
      variant: "body",
    });
    components.find((c) => c.id === "root").children = ["header", "summary", "dates-row", "empty", "back-btn"];
  }

  components.push(
    {
      id: "back-text",
      component: "Text",
      text: "Change dates",
    },
    {
      id: "back-btn",
      component: "Button",
      child: "back-text",
      variant: "secondary",
      action: { event: { name: "search_rooms", context: { reset: true } } },
    }
  );

  return [
    ...createSurfaceMessages(),
    msg({
      updateComponents: {
        surfaceId: SURFACE_ID,
        components,
      },
    }),
    msg({
      updateDataModel: {
        surfaceId: SURFACE_ID,
        path: "/booking",
        value: {
          checkIn,
          checkOut,
          guests,
          selectedRoomId: null,
          roomIds: rooms.map((r) => r.roomId),
        },
      },
    }),
  ];
}

/**
 * Confirmation surface
 */
export function generateConfirmationSurface({
  checkIn,
  checkOut,
  guests = 2,
  room,
  bookingId,
  confirmed = false,
}) {
  const total = room.pricing?.total ?? room.basePrice;
  const nightly = room.pricing?.nightlyRate ?? room.basePrice;
  const name = room.name;

  const components = [
    {
      id: "root",
      component: "Column",
      children: confirmed
        ? ["header", "badge", "summary-card", "done"]
        : ["header", "summary-card", "confirm-btn", "back-btn"],
      gap: "md",
    },
    {
      id: "header",
      component: "Text",
      text: confirmed ? "You're booked" : "Confirm your stay",
      variant: "h1",
    },
    {
      id: "summary-card",
      component: "Card",
      child: "summary-col",
    },
    {
      id: "summary-col",
      component: "Column",
      children: ["room-name", "dates", "guests-line", "price-line", "policy"],
      gap: "sm",
    },
    {
      id: "room-name",
      component: "Text",
      text: name,
      variant: "h2",
    },
    {
      id: "dates",
      component: "Text",
      text: `${checkIn} → ${checkOut}`,
      variant: "body",
    },
    {
      id: "guests-line",
      component: "Text",
      text: `${guests} guest${guests === 1 ? "" : "s"}`,
      variant: "caption",
    },
    {
      id: "price-line",
      component: "Text",
      text: `$${nightly}/night · Estimated total $${total}`,
      variant: "body",
    },
    {
      id: "policy",
      component: "Text",
      text: "Demo hold only — no payment collected. Free cancellation narrative applies.",
      variant: "caption",
    },
  ];

  if (confirmed) {
    components.push(
      {
        id: "badge",
        component: "Text",
        text: `Confirmation ${bookingId}`,
        variant: "h2",
      },
      {
        id: "done",
        component: "Text",
        text: "Share this demo: agents discovered Lumina via Agent Card and rendered this UI from A2UI JSON.",
        variant: "body",
      }
    );
  } else {
    components.push(
      {
        id: "confirm-text",
        component: "Text",
        text: "Confirm booking",
      },
      {
        id: "confirm-btn",
        component: "Button",
        child: "confirm-text",
        variant: "primary",
        action: {
          event: {
            name: "confirm_booking",
            context: { roomId: room.roomId || room.id },
          },
        },
      },
      {
        id: "back-text",
        component: "Text",
        text: "Back to rooms",
      },
      {
        id: "back-btn",
        component: "Button",
        child: "back-text",
        variant: "secondary",
        action: { event: { name: "search_rooms" } },
      }
    );
  }

  return [
    ...createSurfaceMessages(),
    msg({
      updateComponents: {
        surfaceId: SURFACE_ID,
        components,
      },
    }),
    msg({
      updateDataModel: {
        surfaceId: SURFACE_ID,
        path: "/booking",
        value: {
          checkIn,
          checkOut,
          guests,
          selectedRoomId: room.roomId || room.id,
          bookingId: bookingId || null,
          confirmed,
        },
      },
    }),
  ];
}

export { SURFACE_ID, CATALOG_ID, A2UI_VERSION };
