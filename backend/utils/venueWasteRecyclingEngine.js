/**
 * venueWasteRecyclingEngine.js
 *
 * Smart stadium waste stream sorting, zero-to-landfill diversion tracking,
 * reusable cup deposit-return loop, and post-match waste audit engine.
 *
 * @module venueWasteRecyclingEngine
 */

// ─── Waste & Cup Deposit Definitions ──────────────────────────────────────────

export const WASTE_STREAMS = {
  RECYCLABLE_PLASTIC: { id: 'RECYCLABLE_PLASTIC', label: 'PET & HDPE Plastics',   divertedFromLandfill: true,  rebatePerKgGBP: 0.18 },
  ALUMINIUM_CANS:     { id: 'ALUMINIUM_CANS',     label: 'Aluminium Cans',        divertedFromLandfill: true,  rebatePerKgGBP: 0.65 },
  ORGANIC_COMPOST:    { id: 'ORGANIC_COMPOST',    label: 'Food & Organic Waste',  divertedFromLandfill: true,  rebatePerKgGBP: 0.05 },
  CARDBOARD_PAPER:    { id: 'CARDBOARD_PAPER',    label: 'Cardboard & Packaging', divertedFromLandfill: true,  rebatePerKgGBP: 0.12 },
  GENERAL_LANDFILL:   { id: 'GENERAL_LANDFILL',   label: 'Residual Landfill',     divertedFromLandfill: false, rebatePerKgGBP: -0.14 }
};

export const CUP_DEPOSIT_GBP = 2.0;
export const ZERO_LANDFILL_TARGET_PCT = 85;

// ─── Profile Initialization ───────────────────────────────────────────────────

/**
 * Create a matchday waste & circular cup tracking profile.
 * @param {string} eventId
 * @param {object} [config]
 * @returns {object} profile
 */
export function createWasteProfile(eventId, config = {}) {
  return {
    eventId,
    createdAt: new Date().toISOString(),
    diversionTargetPct: config.diversionTargetPct ?? ZERO_LANDFILL_TARGET_PCT,
    streamsKg: {
      RECYCLABLE_PLASTIC: 0,
      ALUMINIUM_CANS: 0,
      ORGANIC_COMPOST: 0,
      CARDBOARD_PAPER: 0,
      GENERAL_LANDFILL: 0
    },
    cups: {
      issued: 0,
      returned: 0,
      depositPoolGBP: 0,
      refundedGBP: 0
    },
    collections: []
  };
}

// ─── Waste Collection Logging ─────────────────────────────────────────────────

/**
 * Log a weighed waste collection batch from a stadium concourse or hospitality zone.
 * @param {object} profile
 * @param {string} streamId
 * @param {number} weightKg
 * @param {string} [zone='North Concourse']
 * @returns {object} collectionRecord
 */
export function logWasteCollection(profile, streamId, weightKg, zone = 'North Concourse') {
  const stream = WASTE_STREAMS[streamId];
  if (!stream) {
    throw new Error(`Unknown waste stream: ${streamId}`);
  }
  if (weightKg <= 0) {
    throw new Error('Weight must be positive');
  }

  const roundedKg = parseFloat(weightKg.toFixed(2));
  profile.streamsKg[streamId] = parseFloat((profile.streamsKg[streamId] + roundedKg).toFixed(2));

  const netValueGBP = parseFloat((roundedKg * stream.rebatePerKgGBP).toFixed(2));
  const record = {
    batchId: `WST-${String(profile.collections.length + 1).padStart(4, '0')}`,
    streamId,
    zone,
    weightKg: roundedKg,
    diverted: stream.divertedFromLandfill,
    netValueGBP,
    loggedAt: new Date().toISOString()
  };

  profile.collections.push(record);
  return record;
}

// ─── Reusable Cup Deposit-Return Loop ─────────────────────────────────────────

/**
 * Issue reusable stadium cups with refundable deposit.
 * @param {object} profile
 * @param {number} count
 * @returns {{ issued: number, depositCollectedGBP: number }}
 */
export function issueReusableCups(profile, count) {
  if (count <= 0) {
    throw new Error('Cup count must be positive');
  }
  const depositCollectedGBP = parseFloat((count * CUP_DEPOSIT_GBP).toFixed(2));
  profile.cups.issued += count;
  profile.cups.depositPoolGBP = parseFloat((profile.cups.depositPoolGBP + depositCollectedGBP).toFixed(2));
  return { issued: count, depositCollectedGBP };
}

/**
 * Process returned reusable cups at concourse return kiosks.
 * @param {object} profile
 * @param {number} count
 * @returns {{ returned: number, refundedGBP: number, returnRatePct: number }}
 */
export function returnReusableCups(profile, count) {
  if (count <= 0) {
    throw new Error('Return count must be positive');
  }
  const refundable = Math.min(count, profile.cups.issued - profile.cups.returned);
  const refundedGBP = parseFloat((refundable * CUP_DEPOSIT_GBP).toFixed(2));

  profile.cups.returned += refundable;
  profile.cups.refundedGBP = parseFloat((profile.cups.refundedGBP + refundedGBP).toFixed(2));

  const returnRatePct = profile.cups.issued > 0
    ? parseFloat(((profile.cups.returned / profile.cups.issued) * 100).toFixed(1))
    : 0;

  return { returned: refundable, refundedGBP, returnRatePct };
}

// ─── Post-Match Waste & Circularity Audit ─────────────────────────────────────

/**
 * Generate a post-match waste diversion and cup circularity report.
 * @param {object} profile
 * @returns {object} report
 */
export function generateWasteAuditReport(profile) {
  const totalKg = Object.values(profile.streamsKg).reduce((s, v) => s + v, 0);
  let divertedKg = 0;
  let netRebateGBP = 0;

  for (const [streamId, kg] of Object.entries(profile.streamsKg)) {
    const stream = WASTE_STREAMS[streamId];
    if (stream.divertedFromLandfill) {
      divertedKg += kg;
    }
    netRebateGBP += kg * stream.rebatePerKgGBP;
  }

  const diversionRatePct = totalKg > 0
    ? parseFloat(((divertedKg / totalKg) * 100).toFixed(1))
    : 0;

  const cupReturnRatePct = profile.cups.issued > 0
    ? parseFloat(((profile.cups.returned / profile.cups.issued) * 100).toFixed(1))
    : 0;

  return {
    eventId: profile.eventId,
    generatedAt: new Date().toISOString(),
    totalWasteKg: parseFloat(totalKg.toFixed(2)),
    divertedKg: parseFloat(divertedKg.toFixed(2)),
    diversionRatePct,
    zeroLandfillTargetMet: diversionRatePct >= profile.diversionTargetPct,
    netRecyclingRebateGBP: parseFloat(netRebateGBP.toFixed(2)),
    cups: {
      issued: profile.cups.issued,
      returned: profile.cups.returned,
      returnRatePct: cupReturnRatePct,
      unclaimedDepositsGBP: parseFloat((profile.cups.depositPoolGBP - profile.cups.refundedGBP).toFixed(2))
    }
  };
}

// ─── Default Export ───────────────────────────────────────────────────────────

export default {
  WASTE_STREAMS,
  CUP_DEPOSIT_GBP,
  ZERO_LANDFILL_TARGET_PCT,
  createWasteProfile,
  logWasteCollection,
  issueReusableCups,
  returnReusableCups,
  generateWasteAuditReport
};
