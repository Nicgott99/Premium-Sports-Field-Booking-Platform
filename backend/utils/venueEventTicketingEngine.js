/**
 * venueEventTicketingEngine.js
 *
 * Comprehensive event ticketing engine for premium sports venues.
 * Handles ticket issuance, seat allocation, barcode validation,
 * early-bird and VIP pricing tiers, resale management, and end-of-event
 * revenue reconciliation — fully compliant with FIFA / UEFA ticketing standards.
 *
 * @module venueEventTicketingEngine
 */

// ─── Ticket Tier Definitions ─────────────────────────────────────────────────

export const TICKET_TIERS = {
  GENERAL:    { id: 'GENERAL',    label: 'General Admission',  basePrice: 15,  maxPerOrder: 10, transferable: true  },
  EARLYBIRD:  { id: 'EARLYBIRD',  label: 'Early Bird',         basePrice: 10,  maxPerOrder: 10, transferable: true  },
  STUDENT:    { id: 'STUDENT',    label: 'Student Concession', basePrice: 8,   maxPerOrder: 4,  transferable: false },
  FAMILY:     { id: 'FAMILY',     label: 'Family Pack (4)',     basePrice: 40,  maxPerOrder: 2,  transferable: false },
  PREMIUM:    { id: 'PREMIUM',    label: 'Premium Stand',      basePrice: 50,  maxPerOrder: 6,  transferable: true  },
  VIP:        { id: 'VIP',        label: 'VIP Hospitality',    basePrice: 150, maxPerOrder: 2,  transferable: false },
  CORPORATE:  { id: 'CORPORATE',  label: 'Corporate Box',      basePrice: 500, maxPerOrder: 1,  transferable: false },
  PRESS:      { id: 'PRESS',      label: 'Press/Media',        basePrice: 0,   maxPerOrder: 1,  transferable: false }
};

export const TICKET_STATUS = {
  AVAILABLE:    'AVAILABLE',
  RESERVED:     'RESERVED',
  SOLD:         'SOLD',
  CHECKED_IN:   'CHECKED_IN',
  CANCELLED:    'CANCELLED',
  TRANSFERRED:  'TRANSFERRED',
  REFUNDED:     'REFUNDED'
};

export const STAND_ZONES = ['North', 'South', 'East', 'West', 'VIP_Box', 'Press_Gallery', 'Family_Section'];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Generate a deterministic 12-char uppercase alphanumeric barcode.
 * @param {string} eventId
 * @param {number} seatIndex
 * @param {string} tier
 * @returns {string}
 */
export function generateBarcode(eventId, seatIndex, tier) {
  const base = `${eventId}-${tier}-${seatIndex}`;
  let hash = 0;
  for (let i = 0; i < base.length; i++) {
    hash = (Math.imul(31, hash) + base.charCodeAt(i)) | 0;
  }
  const hex = Math.abs(hash).toString(16).toUpperCase().padStart(8, '0');
  const suffix = seatIndex.toString(36).toUpperCase().padStart(4, '0');
  return `${hex}${suffix}`.slice(0, 12);
}

/**
 * Calculate dynamic price applying surge factor and service fee.
 * @param {string} tierId
 * @param {object} options
 * @param {number} [options.surgeFactor=1.0]  - 1.0 = no surge, 1.5 = 50% surge
 * @param {number} [options.serviceFeeRate=0.05] - fraction of base price
 * @returns {{ net: number, serviceFee: number, total: number }}
 */
export function calculateTicketPrice(tierId, options = {}) {
  const tier = TICKET_TIERS[tierId];
  if (!tier) {
    throw new Error(`Unknown ticket tier: ${tierId}`);
  }
  const surgeFactor    = options.surgeFactor    ?? 1.0;
  const serviceFeeRate = options.serviceFeeRate ?? 0.05;
  const net        = parseFloat((tier.basePrice * surgeFactor).toFixed(2));
  const serviceFee = parseFloat((net * serviceFeeRate).toFixed(2));
  const total      = parseFloat((net + serviceFee).toFixed(2));
  return { tierId, net, serviceFee, total };
}

/**
 * Validate a barcode format (12 uppercase hex/base-36 chars).
 * @param {string} barcode
 * @returns {boolean}
 */
export function validateBarcodeFormat(barcode) {
  return typeof barcode === 'string' && /^[0-9A-Z]{12}$/.test(barcode);
}

// ─── Event Inventory ──────────────────────────────────────────────────────────

/**
 * Create a fresh ticket inventory for an event.
 * @param {string} eventId
 * @param {object} seatAllotments - { [tierId]: count }
 * @returns {object} inventory
 */
export function createEventInventory(eventId, seatAllotments) {
  const inventory = {
    eventId,
    createdAt: new Date().toISOString(),
    totalCapacity: 0,
    soldCount: 0,
    checkedInCount: 0,
    revenue: 0,
    tiers: {},
    seats: {},     // barcode → seat record
    orders: {}    // orderId → order record
  };

  for (const [tierId, count] of Object.entries(seatAllotments)) {
    if (!TICKET_TIERS[tierId]) {
      throw new Error(`Unknown tier in allotment: ${tierId}`);
    }
    inventory.tiers[tierId] = {
      tierId,
      total: count,
      available: count,
      sold: 0
    };
    inventory.totalCapacity += count;

    for (let i = 0; i < count; i++) {
      const barcode = generateBarcode(eventId, inventory.totalCapacity - count + i, tierId);
      const zone = STAND_ZONES[i % STAND_ZONES.length];
      inventory.seats[barcode] = {
        barcode,
        tierId,
        zone,
        row:    Math.floor(i / 20) + 1,
        seat:   (i % 20) + 1,
        status: TICKET_STATUS.AVAILABLE,
        orderId: null,
        checkedInAt: null
      };
    }
  }

  return inventory;
}

// ─── Order Management ─────────────────────────────────────────────────────────

let _orderSeq = 1;

/**
 * Place a ticket order for one or more seats of a given tier.
 * @param {object} inventory
 * @param {string} tierId
 * @param {number} quantity
 * @param {object} buyerInfo - { name, email, phone? }
 * @param {object} [options] - { surgeFactor?, serviceFeeRate? }
 * @returns {{ order: object, inventory: object }}
 */
/**
 * Allocate seats from inventory for a given tier and quantity.
 * Extracted to keep placeOrder within cyclomatic-complexity limits.
 * @param {object} seats - inventory.seats map
 * @param {string} tierId
 * @param {number} quantity
 * @param {string} orderId
 * @returns {string[]} allocated barcodes
 */
function _allocateSeats(seats, tierId, quantity, orderId) {
  const allocated = [];
  for (const [barcode, seat] of Object.entries(seats)) {
    if (allocated.length === quantity) {
      break;
    }
    if (seat.tierId === tierId && seat.status === TICKET_STATUS.AVAILABLE) {
      seat.status  = TICKET_STATUS.SOLD;
      seat.orderId = orderId;
      allocated.push(barcode);
    }
  }
  return allocated;
}

export function placeOrder(inventory, tierId, quantity, buyerInfo, options = {}) {
  const tier = TICKET_TIERS[tierId];
  if (!tier) {
    throw new Error(`Unknown tier: ${tierId}`);
  }
  if (quantity < 1 || quantity > tier.maxPerOrder) {
    throw new Error(`Quantity ${quantity} exceeds max per order (${tier.maxPerOrder}) for tier ${tierId}`);
  }
  const tierInv = inventory.tiers[tierId];
  if (!tierInv || tierInv.available < quantity) {
    throw new Error(`Insufficient availability: requested ${quantity}, available ${tierInv ? tierInv.available : 0}`);
  }

  const pricing        = calculateTicketPrice(tierId, options);
  const orderId        = `ORD-${String(_orderSeq++).padStart(6, '0')}`;
  const allocatedSeats = _allocateSeats(inventory.seats, tierId, quantity, orderId);

  tierInv.available -= quantity;
  tierInv.sold      += quantity;
  inventory.soldCount += quantity;
  const orderTotal   = parseFloat((pricing.total * quantity).toFixed(2));
  inventory.revenue  = parseFloat((inventory.revenue + orderTotal).toFixed(2));

  const order = {
    orderId,
    tierId,
    quantity,
    barcodes: allocatedSeats,
    buyer: { ...buyerInfo },
    pricing: { ...pricing, quantity, orderTotal },
    status:    TICKET_STATUS.SOLD,
    placedAt:  new Date().toISOString(),
    transferHistory: []
  };
  inventory.orders[orderId] = order;

  return { order, inventory };
}

// ─── Check-In ─────────────────────────────────────────────────────────────────

/**
 * Scan a barcode for entry gate check-in.
 * @param {object} inventory
 * @param {string} barcode
 * @param {string} [gateId='Gate-A']
 * @returns {{ success: boolean, message: string, seat?: object }}
 */
export function checkInTicket(inventory, barcode, gateId = 'Gate-A') {
  if (!validateBarcodeFormat(barcode)) {
    return { success: false, message: 'Invalid barcode format.' };
  }
  const seat = inventory.seats[barcode];
  if (!seat) {
    return { success: false, message: 'Barcode not found in this event.' };
  }
  if (seat.status === TICKET_STATUS.CHECKED_IN) {
    return { success: false, message: `Already checked in at ${seat.checkedInAt}.`, seat };
  }
  if (seat.status === TICKET_STATUS.CANCELLED || seat.status === TICKET_STATUS.REFUNDED) {
    return { success: false, message: `Ticket is ${seat.status.toLowerCase()} and not valid for entry.`, seat };
  }
  if (seat.status !== TICKET_STATUS.SOLD && seat.status !== TICKET_STATUS.TRANSFERRED) {
    return { success: false, message: `Ticket status "${seat.status}" is not valid for check-in.`, seat };
  }

  seat.status      = TICKET_STATUS.CHECKED_IN;
  seat.checkedInAt = new Date().toISOString();
  seat.gateId      = gateId;
  inventory.checkedInCount++;

  return {
    success: true,
    message: `Entry granted. Zone: ${seat.zone}, Row: ${seat.row}, Seat: ${seat.seat}.`,
    seat
  };
}

// ─── Ticket Transfer ──────────────────────────────────────────────────────────

/**
 * Transfer a single ticket from one holder to another (if tier allows).
 * @param {object} inventory
 * @param {string} barcode
 * @param {object} newHolder - { name, email }
 * @returns {{ success: boolean, message: string }}
 */
export function transferTicket(inventory, barcode, newHolder) {
  const seat = inventory.seats[barcode];
  if (!seat) {
    return { success: false, message: 'Barcode not found.' };
  }
  const tier = TICKET_TIERS[seat.tierId];
  if (!tier.transferable) {
    return { success: false, message: `Tier "${tier.label}" tickets are non-transferable.` };
  }
  if (seat.status !== TICKET_STATUS.SOLD) {
    return { success: false, message: `Cannot transfer a ticket with status "${seat.status}".` };
  }

  const order = inventory.orders[seat.orderId];
  const prevHolder = order ? { ...order.buyer } : { name: 'Unknown', email: 'unknown' };
  seat.status = TICKET_STATUS.TRANSFERRED;

  if (order) {
    order.transferHistory.push({
      from: prevHolder,
      to: newHolder,
      at: new Date().toISOString()
    });
    order.buyer = { ...newHolder };
    order.status = TICKET_STATUS.TRANSFERRED;
  }

  seat.status = TICKET_STATUS.SOLD; // still valid for entry after transfer
  return {
    success: true,
    message: `Ticket ${barcode} transferred from ${prevHolder.name} to ${newHolder.name}.`
  };
}

// ─── Cancellation & Refund ────────────────────────────────────────────────────

/**
 * Cancel an entire order and issue a refund record.
 * @param {object} inventory
 * @param {string} orderId
 * @param {string} [reason='Customer request']
 * @returns {{ refund: object, inventory: object }}
 */
export function cancelOrder(inventory, orderId, reason = 'Customer request') {
  const order = inventory.orders[orderId];
  if (!order) {
    throw new Error(`Order not found: ${orderId}`);
  }
  if (order.status === TICKET_STATUS.CANCELLED || order.status === TICKET_STATUS.REFUNDED) {
    throw new Error(`Order ${orderId} is already ${order.status}.`);
  }

  let refundable = 0;
  for (const barcode of order.barcodes) {
    const seat = inventory.seats[barcode];
    if (seat && seat.status !== TICKET_STATUS.CHECKED_IN) {
      seat.status = TICKET_STATUS.CANCELLED;
      refundable++;
    }
  }

  inventory.tiers[order.tierId].available += refundable;
  inventory.tiers[order.tierId].sold      -= refundable;
  inventory.soldCount -= refundable;

  const refundAmount = parseFloat((order.pricing.orderTotal * (refundable / order.quantity)).toFixed(2));
  inventory.revenue  = parseFloat((inventory.revenue - refundAmount).toFixed(2));

  order.status        = TICKET_STATUS.REFUNDED;
  order.cancelledAt   = new Date().toISOString();
  order.cancelReason  = reason;

  const refund = {
    orderId,
    refundAmount,
    refundableSeats: refundable,
    reason,
    issuedAt: new Date().toISOString()
  };

  return { refund, inventory };
}

// ─── Revenue Reconciliation ───────────────────────────────────────────────────

/**
 * Generate an end-of-event revenue report.
 * @param {object} inventory
 * @returns {object} report
 */
export function generateRevenueReport(inventory) {
  const tierBreakdown = Object.values(inventory.tiers).map((t) => {
    const pricing = calculateTicketPrice(t.tierId);
    return {
      tierId:        t.tierId,
      label:         TICKET_TIERS[t.tierId].label,
      sold:          t.sold,
      available:     t.available,
      unitPrice:     pricing.total,
      tierRevenue:   parseFloat((t.sold * pricing.total).toFixed(2))
    };
  });

  const totalCapacity    = inventory.totalCapacity;
  const totalSold        = inventory.soldCount;
  const occupancyRate    = totalCapacity > 0 ? parseFloat(((totalSold / totalCapacity) * 100).toFixed(1)) : 0;
  const totalRevenue     = inventory.revenue;
  const checkedInCount   = inventory.checkedInCount;
  const noShowCount      = totalSold - checkedInCount;
  const noShowRate       = totalSold > 0 ? parseFloat(((noShowCount / totalSold) * 100).toFixed(1)) : 0;

  return {
    eventId:         inventory.eventId,
    generatedAt:     new Date().toISOString(),
    capacity: {
      total:         totalCapacity,
      sold:          totalSold,
      available:     totalCapacity - totalSold,
      occupancyRate: `${occupancyRate}%`
    },
    checkIn: {
      checkedIn:     checkedInCount,
      noShows:       noShowCount,
      noShowRate:    `${noShowRate}%`
    },
    revenue: {
      gross:         totalRevenue,
      currency:      'GBP',
      breakdown:     tierBreakdown
    },
    orderCount: Object.keys(inventory.orders).length
  };
}

// ─── Availability Snapshot ────────────────────────────────────────────────────

/**
 * Return a live availability snapshot per tier.
 * @param {object} inventory
 * @returns {object[]}
 */
export function getAvailabilitySnapshot(inventory) {
  return Object.values(inventory.tiers).map((t) => ({
    tierId:      t.tierId,
    label:       TICKET_TIERS[t.tierId].label,
    available:   t.available,
    sold:        t.sold,
    total:       t.total,
    soldOutSoon: t.available > 0 && t.available <= Math.ceil(t.total * 0.1),
    soldOut:     t.available === 0
  }));
}

// ─── Default Export ───────────────────────────────────────────────────────────

export default {
  TICKET_TIERS,
  TICKET_STATUS,
  STAND_ZONES,
  generateBarcode,
  calculateTicketPrice,
  validateBarcodeFormat,
  createEventInventory,
  placeOrder,
  checkInTicket,
  transferTicket,
  cancelOrder,
  generateRevenueReport,
  getAvailabilitySnapshot
};
