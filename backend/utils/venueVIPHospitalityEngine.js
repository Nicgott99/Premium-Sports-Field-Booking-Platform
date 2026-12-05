/**
 * venueVIPHospitalityEngine.js
 *
 * Executive VIP suite, lounge, guest accreditation, dietary compliance,
 * and sommelier/catering pre-order engine for premium sports venues.
 *
 * @module venueVIPHospitalityEngine
 */

// ─── Hospitality Definitions ──────────────────────────────────────────────────

export const SUITE_TIERS = {
  ROYAL_BOX:        { id: 'ROYAL_BOX',        label: 'Royal Box',        maxCapacity: 20, basePriceGBP: 4500 },
  EXECUTIVE_SUITE:  { id: 'EXECUTIVE_SUITE',  label: 'Executive Suite',  maxCapacity: 12, basePriceGBP: 2400 },
  PITCHSIDE_LOUNGE: { id: 'PITCHSIDE_LOUNGE', label: 'Pitchside Lounge', maxCapacity: 16, basePriceGBP: 3100 },
  PLATINUM_CLUB:    { id: 'PLATINUM_CLUB',    label: 'Platinum Club',    maxCapacity: 8,  basePriceGBP: 1500 }
};

export const HOSPITALITY_PACKAGES = {
  CHAMPAGNE_RECEPTION: { id: 'CHAMPAGNE_RECEPTION', label: 'Champagne Reception', pricePerGuestGBP: 65 },
  THREE_COURSE_DINING: { id: 'THREE_COURSE_DINING', label: 'Three-Course Dining', pricePerGuestGBP: 120 },
  HALF_TIME_CANAPES:   { id: 'HALF_TIME_CANAPES',   label: 'Half-Time Canapes',   pricePerGuestGBP: 45 },
  CHAUFFEUR_TRANSFER:  { id: 'CHAUFFEUR_TRANSFER',  label: 'Chauffeur Transfer',  pricePerGuestGBP: 95 }
};

export const DIETARY_TAGS = [
  'HALAL',
  'VEGAN',
  'VEGETARIAN',
  'GLUTEN_FREE',
  'NUT_FREE',
  'DAIRY_FREE'
];

export const BOOKING_STATUS = {
  CONFIRMED:  'CONFIRMED',
  CHECKED_IN: 'CHECKED_IN',
  CANCELLED:  'CANCELLED'
};

const SERVICE_CHARGE_RATE = 0.125;

// ─── Registry Initialization ──────────────────────────────────────────────────

/**
 * Create a VIP hospitality registry for a matchday or event.
 * @param {string} eventId
 * @param {Array<{ suiteId: string, tierId: string, concierge?: string }>} suiteConfigs
 * @returns {object} registry
 */
export function createHospitalityRegistry(eventId, suiteConfigs = []) {
  const suites = {};

  for (const cfg of suiteConfigs) {
    const tier = SUITE_TIERS[cfg.tierId];
    if (!tier) {
      throw new Error(`Unknown suite tier: ${cfg.tierId}`);
    }
    suites[cfg.suiteId] = {
      suiteId: cfg.suiteId,
      tierId: cfg.tierId,
      label: tier.label,
      maxCapacity: tier.maxCapacity,
      basePriceGBP: tier.basePriceGBP,
      concierge: cfg.concierge ?? 'Dedicated Host',
      booked: false,
      bookingId: null
    };
  }

  return {
    eventId,
    createdAt: new Date().toISOString(),
    suites,
    bookings: {},
    bookingSeq: 1,
    totalRevenueGBP: 0
  };
}

// ─── Suite Booking ────────────────────────────────────────────────────────────

/**
 * Book an executive suite or VIP lounge with optional per-guest packages.
 * @param {object} registry
 * @param {string} suiteId
 * @param {object} hostInfo - { name, company?, email }
 * @param {number} guestCount
 * @param {string[]} [packageIds=[]]
 * @returns {object} booking
 */
export function bookHospitalitySuite(registry, suiteId, hostInfo, guestCount, packageIds = []) {
  const suite = registry.suites[suiteId];
  if (!suite) {
    throw new Error(`Suite not found: ${suiteId}`);
  }
  if (suite.booked) {
    throw new Error(`Suite ${suiteId} is already booked`);
  }
  if (guestCount < 1 || guestCount > suite.maxCapacity) {
    throw new Error(`Guest count ${guestCount} out of range (1-${suite.maxCapacity})`);
  }

  let packagePerGuestGBP = 0;
  for (const pkgId of packageIds) {
    const pkg = HOSPITALITY_PACKAGES[pkgId];
    if (!pkg) {
      throw new Error(`Unknown hospitality package: ${pkgId}`);
    }
    packagePerGuestGBP += pkg.pricePerGuestGBP;
  }

  const packagesSubtotal = parseFloat((packagePerGuestGBP * guestCount).toFixed(2));
  const subtotal = parseFloat((suite.basePriceGBP + packagesSubtotal).toFixed(2));
  const serviceCharge = parseFloat((subtotal * SERVICE_CHARGE_RATE).toFixed(2));
  const totalGBP = parseFloat((subtotal + serviceCharge).toFixed(2));

  const bookingId = `VIP-${String(registry.bookingSeq).padStart(4, '0')}`;
  registry.bookingSeq += 1;

  const booking = {
    bookingId,
    suiteId,
    tierId: suite.tierId,
    host: { ...hostInfo },
    guestCount,
    packageIds: [...packageIds],
    guests: [],
    cateringOrders: [],
    cateringTotalGBP: 0,
    pricing: {
      suiteBaseGBP: suite.basePriceGBP,
      packagesSubtotalGBP: packagesSubtotal,
      serviceChargeGBP: serviceCharge,
      totalGBP
    },
    status: BOOKING_STATUS.CONFIRMED,
    bookedAt: new Date().toISOString()
  };

  suite.booked = true;
  suite.bookingId = bookingId;
  registry.bookings[bookingId] = booking;
  registry.totalRevenueGBP = parseFloat((registry.totalRevenueGBP + totalGBP).toFixed(2));

  return booking;
}

// ─── Guest Accreditation & Check-In ───────────────────────────────────────────

function _generatePassCode(bookingId, index) {
  return `${bookingId}-G${String(index + 1).padStart(2, '0')}`;
}

/**
 * Register a named VIP guest to a suite booking with dietary preferences.
 * @param {object} registry
 * @param {string} bookingId
 * @param {object} guest - { name, dietary?: string[] }
 * @returns {object} guestRecord
 */
export function registerSuiteGuest(registry, bookingId, guest) {
  const booking = registry.bookings[bookingId];
  if (!booking) {
    throw new Error(`Booking not found: ${bookingId}`);
  }
  if (booking.guests.length >= booking.guestCount) {
    throw new Error(`Guest list full (${booking.guestCount}) for ${bookingId}`);
  }

  const dietary = (guest.dietary ?? []).filter((tag) => DIETARY_TAGS.includes(tag));
  const passCode = _generatePassCode(bookingId, booking.guests.length);

  const guestRecord = {
    passCode,
    name: guest.name,
    dietary,
    checkedIn: false,
    checkedInAt: null
  };

  booking.guests.push(guestRecord);
  return guestRecord;
}

/**
 * Check in a VIP guest at lounge reception using their pass code.
 * @param {object} registry
 * @param {string} bookingId
 * @param {string} passCode
 * @returns {{ success: boolean, message: string, guest?: object }}
 */
export function checkInSuiteGuest(registry, bookingId, passCode) {
  const booking = registry.bookings[bookingId];
  if (!booking) {
    return { success: false, message: `Booking ${bookingId} not found.` };
  }

  const guest = booking.guests.find((g) => g.passCode === passCode);
  if (!guest) {
    return { success: false, message: `Pass code ${passCode} not found on ${bookingId}.` };
  }
  if (guest.checkedIn) {
    return { success: false, message: `${guest.name} is already checked in.`, guest };
  }

  guest.checkedIn = true;
  guest.checkedInAt = new Date().toISOString();
  booking.status = BOOKING_STATUS.CHECKED_IN;

  return {
    success: true,
    message: `Welcome ${guest.name} to ${booking.suiteId}.`,
    guest
  };
}

// ─── In-Suite Catering & Sommelier Orders ─────────────────────────────────────

/**
 * Place an additional in-suite catering or beverage order.
 * @param {object} registry
 * @param {string} bookingId
 * @param {Array<{ item: string, qty: number, unitPriceGBP: number }>} items
 * @returns {object} cateringOrder
 */
export function placeSuiteCateringOrder(registry, bookingId, items) {
  const booking = registry.bookings[bookingId];
  if (!booking) {
    throw new Error(`Booking not found: ${bookingId}`);
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Catering order must contain at least one item');
  }

  let orderTotal = 0;
  for (const line of items) {
    orderTotal += line.qty * line.unitPriceGBP;
  }
  orderTotal = parseFloat(orderTotal.toFixed(2));

  const cateringOrder = {
    orderNumber: booking.cateringOrders.length + 1,
    items: items.map((i) => ({ ...i })),
    totalGBP: orderTotal,
    orderedAt: new Date().toISOString()
  };

  booking.cateringOrders.push(cateringOrder);
  booking.cateringTotalGBP = parseFloat((booking.cateringTotalGBP + orderTotal).toFixed(2));
  registry.totalRevenueGBP = parseFloat((registry.totalRevenueGBP + orderTotal).toFixed(2));

  return cateringOrder;
}

// ─── Hospitality Reconciliation Report ────────────────────────────────────────

/**
 * Generate an end-of-event VIP hospitality summary and revenue report.
 * @param {object} registry
 * @returns {object} report
 */
export function generateHospitalityReport(registry) {
  const suiteList = Object.values(registry.suites);
  const bookedSuites = suiteList.filter((s) => s.booked).length;
  const bookingList = Object.values(registry.bookings);

  let registeredGuests = 0;
  let checkedInGuests = 0;
  const dietaryCounts = {};

  for (const booking of bookingList) {
    registeredGuests += booking.guests.length;
    for (const guest of booking.guests) {
      if (guest.checkedIn) {
        checkedInGuests += 1;
      }
      for (const tag of guest.dietary) {
        dietaryCounts[tag] = (dietaryCounts[tag] || 0) + 1;
      }
    }
  }

  const suiteOccupancyPct = suiteList.length > 0
    ? parseFloat(((bookedSuites / suiteList.length) * 100).toFixed(1))
    : 0;

  return {
    eventId: registry.eventId,
    generatedAt: new Date().toISOString(),
    suites: {
      total: suiteList.length,
      booked: bookedSuites,
      occupancyPct: suiteOccupancyPct
    },
    guests: {
      registered: registeredGuests,
      checkedIn: checkedInGuests,
      dietaryCounts
    },
    totalRevenueGBP: registry.totalRevenueGBP
  };
}

// ─── Default Export ───────────────────────────────────────────────────────────

export default {
  SUITE_TIERS,
  HOSPITALITY_PACKAGES,
  DIETARY_TAGS,
  BOOKING_STATUS,
  createHospitalityRegistry,
  bookHospitalitySuite,
  registerSuiteGuest,
  checkInSuiteGuest,
  placeSuiteCateringOrder,
  generateHospitalityReport
};
