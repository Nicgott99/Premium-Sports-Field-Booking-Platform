/**
 * venueAccessibilitySupportEngine.js
 *
 * Stadium accessibility & inclusion engine managing wheelchair bay allocation,
 * companion seating, sensory room bookings, and audio-descriptive commentary (ADC)
 * headset dispatch — aligned with UEFA/CAFE Accessible Stadium standards.
 *
 * @module venueAccessibilitySupportEngine
 */

// ─── Accessibility Definitions ────────────────────────────────────────────────

export const ACCESS_ZONES = {
  WHEELCHAIR_PLATFORM: { id: 'WHEELCHAIR_PLATFORM', label: 'Elevated Wheelchair Platform', companionIncluded: true },
  AMBULANT_EASY_ACCESS:{ id: 'AMBULANT_EASY_ACCESS',label: 'Easy-Access Step-Free Seat',   companionIncluded: true },
  SENSORY_ROOM:        { id: 'SENSORY_ROOM',        label: 'Quiet Sensory Viewing Room',   companionIncluded: true }
};

export const ASSISTIVE_DEVICES = {
  ADC_HEADSET:    { id: 'ADC_HEADSET',    label: 'Audio-Descriptive Commentary Headset' },
  HEARING_LOOP:   { id: 'HEARING_LOOP',   label: 'Induction Hearing Loop Receiver' },
  SENSORY_KIT:    { id: 'SENSORY_KIT',    label: 'Noise-Cancelling Sensory Kit' }
};

// ─── Registry Initialization ──────────────────────────────────────────────────

/**
 * Create a matchday accessibility registry.
 * @param {string} eventId
 * @param {object} [capacity]
 * @returns {object} registry
 */
export function createAccessibilityRegistry(eventId, capacity = {}) {
  return {
    eventId,
    createdAt: new Date().toISOString(),
    bays: {
      WHEELCHAIR_PLATFORM:  { total: capacity.wheelchairBays ?? 40, occupied: 0 },
      AMBULANT_EASY_ACCESS: { total: capacity.ambulantSeats  ?? 60, occupied: 0 },
      SENSORY_ROOM:         { total: capacity.sensorySlots   ?? 8,  occupied: 0 }
    },
    devices: {
      ADC_HEADSET:  { total: capacity.adcHeadsets  ?? 50, issued: 0 },
      HEARING_LOOP: { total: capacity.hearingLoops ?? 30, issued: 0 },
      SENSORY_KIT:  { total: capacity.sensoryKits  ?? 25, issued: 0 }
    },
    bookings: [],
    deviceLoans: []
  };
}

// ─── Accessible Bay & Sensory Room Booking ────────────────────────────────────

/**
 * Reserve an accessible bay or sensory room slot with optional companion pass.
 * @param {object} registry
 * @param {object} request - { supporterName, zoneId, companionRequired?, notes? }
 * @returns {object} booking
 */
export function bookAccessibleBay(registry, request) {
  const zone = ACCESS_ZONES[request.zoneId];
  if (!zone) {
    throw new Error(`Unknown access zone: ${request.zoneId}`);
  }

  const bayPool = registry.bays[request.zoneId];
  if (bayPool.occupied >= bayPool.total) {
    throw new Error(`No remaining capacity in ${zone.label}`);
  }

  bayPool.occupied += 1;
  const booking = {
    bookingId: `ACC-${String(registry.bookings.length + 1).padStart(4, '0')}`,
    supporterName: request.supporterName,
    zoneId: request.zoneId,
    companionIncluded: Boolean(request.companionRequired ?? zone.companionIncluded),
    notes: request.notes ?? '',
    checkedIn: false,
    bookedAt: new Date().toISOString()
  };

  registry.bookings.push(booking);
  return booking;
}

// ─── Assistive Device Dispatch ────────────────────────────────────────────────

/**
 * Issue an assistive device (ADC headset, hearing loop, or sensory kit).
 * @param {object} registry
 * @param {string} deviceId
 * @param {string} supporterName
 * @returns {object} loanRecord
 */
export function issueAssistiveDevice(registry, deviceId, supporterName) {
  const deviceMeta = ASSISTIVE_DEVICES[deviceId];
  if (!deviceMeta) {
    throw new Error(`Unknown assistive device: ${deviceId}`);
  }

  const pool = registry.devices[deviceId];
  if (pool.issued >= pool.total) {
    throw new Error(`All ${deviceMeta.label} units are currently issued.`);
  }

  pool.issued += 1;
  const loan = {
    loanId: `DEV-${String(registry.deviceLoans.length + 1).padStart(4, '0')}`,
    deviceId,
    label: deviceMeta.label,
    supporterName,
    returned: false,
    issuedAt: new Date().toISOString()
  };

  registry.deviceLoans.push(loan);
  return loan;
}

/**
 * Mark an assistive device loan as returned post-match.
 * @param {object} registry
 * @param {string} loanId
 * @returns {{ returned: boolean, loanId: string }}
 */
export function returnAssistiveDevice(registry, loanId) {
  const loan = registry.deviceLoans.find((l) => l.loanId === loanId);
  if (!loan || loan.returned) {
    return { returned: false, loanId };
  }
  loan.returned = true;
  registry.devices[loan.deviceId].issued = Math.max(0, registry.devices[loan.deviceId].issued - 1);
  return { returned: true, loanId };
}

// ─── Accessibility Compliance Report ──────────────────────────────────────────

/**
 * Generate a matchday accessibility utilization and compliance report.
 * @param {object} registry
 * @returns {object} report
 */
export function generateAccessibilityReport(registry) {
  const totalBays = Object.values(registry.bays).reduce((s, b) => s + b.total, 0);
  const occupiedBays = Object.values(registry.bays).reduce((s, b) => s + b.occupied, 0);
  const utilizationPct = totalBays > 0 ? parseFloat(((occupiedBays / totalBays) * 100).toFixed(1)) : 0;

  return {
    eventId: registry.eventId,
    generatedAt: new Date().toISOString(),
    bays: { ...registry.bays },
    overallUtilizationPct: utilizationPct,
    companionPassesIssued: registry.bookings.filter((b) => b.companionIncluded).length,
    activeDeviceLoans: registry.deviceLoans.filter((l) => !l.returned).length
  };
}

// ─── Default Export ───────────────────────────────────────────────────────────

export default {
  ACCESS_ZONES,
  ASSISTIVE_DEVICES,
  createAccessibilityRegistry,
  bookAccessibleBay,
  issueAssistiveDevice,
  returnAssistiveDevice,
  generateAccessibilityReport
};
