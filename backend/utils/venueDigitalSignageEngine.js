/**
 * venueDigitalSignageEngine.js
 *
 * Stadium concourse digital signage, dynamic wayfinding queue-time routing,
 * sponsor ad-slot rotation, and emergency evacuation override engine.
 *
 * @module venueDigitalSignageEngine
 */

// ─── Signage Definitions ──────────────────────────────────────────────────────

export const DISPLAY_ZONES = {
  NORTH_CONCOURSE: { id: 'NORTH_CONCOURSE', label: 'North Concourse Displays' },
  SOUTH_PLAZA:     { id: 'SOUTH_PLAZA',     label: 'South Fan Plaza Totems' },
  EAST_TURNSTILES: { id: 'EAST_TURNSTILES', label: 'East Turnstile Headers' },
  VIP_ATRIUM:      { id: 'VIP_ATRIUM',      label: 'VIP Atrium Screens' }
};

export const SIGNAGE_MODES = {
  WAYFINDING: 'WAYFINDING',
  SPONSOR_AD: 'SPONSOR_AD',
  MATCH_INFO: 'MATCH_INFO',
  EMERGENCY:  'EMERGENCY'
};

// ─── Network Initialization ───────────────────────────────────────────────────

/**
 * Create a stadium digital signage network.
 * @param {string} venueId
 * @param {Array<{ screenId: string, zoneId: string }>} screenConfigs
 * @returns {object} network
 */
export function createSignageNetwork(venueId, screenConfigs = []) {
  const screens = {};
  for (const cfg of screenConfigs) {
    if (!DISPLAY_ZONES[cfg.zoneId]) {
      throw new Error(`Unknown display zone: ${cfg.zoneId}`);
    }
    screens[cfg.screenId] = {
      screenId: cfg.screenId,
      zoneId: cfg.zoneId,
      mode: SIGNAGE_MODES.MATCH_INFO,
      message: 'Welcome to Matchday Operations',
      online: true,
      updatedAt: new Date().toISOString()
    };
  }

  return {
    venueId,
    createdAt: new Date().toISOString(),
    emergencyOverride: false,
    screens,
    sponsorImpressions: {}
  };
}

// ─── Dynamic Wayfinding & Sponsor Rotation ────────────────────────────────────

/**
 * Push dynamic queue-time wayfinding guidance to screens in a zone.
 * @param {object} network
 * @param {string} zoneId
 * @param {string} recommendedGate
 * @param {number} waitMinutes
 * @returns {number} screensUpdated
 */
export function pushWayfindingUpdate(network, zoneId, recommendedGate, waitMinutes) {
  if (network.emergencyOverride) {
    return 0;
  }

  let updated = 0;
  for (const screen of Object.values(network.screens)) {
    if (screen.zoneId === zoneId && screen.online) {
      screen.mode = SIGNAGE_MODES.WAYFINDING;
      screen.message = `Fastest Entry: ${recommendedGate} (~${waitMinutes} min wait)`;
      screen.updatedAt = new Date().toISOString();
      updated += 1;
    }
  }
  return updated;
}

/**
 * Rotate a sponsor creative across non-emergency online screens.
 * @param {object} network
 * @param {string} sponsorName
 * @param {string} campaignText
 * @returns {number} impressionsLogged
 */
export function rotateSponsorSlot(network, sponsorName, campaignText) {
  if (network.emergencyOverride) {
    return 0;
  }

  let count = 0;
  for (const screen of Object.values(network.screens)) {
    if (screen.online) {
      screen.mode = SIGNAGE_MODES.SPONSOR_AD;
      screen.message = `${sponsorName}: ${campaignText}`;
      screen.updatedAt = new Date().toISOString();
      count += 1;
    }
  }

  network.sponsorImpressions[sponsorName] = (network.sponsorImpressions[sponsorName] || 0) + count;
  return count;
}

// ─── Emergency Override ───────────────────────────────────────────────────────

/**
 * Trigger or clear a stadium-wide emergency evacuation signage override.
 * @param {object} network
 * @param {boolean} active
 * @param {string} [instruction='Proceed calmly to nearest marked exit.']
 * @returns {{ emergencyOverride: boolean, screensAffected: number }}
 */
export function setEmergencySignageOverride(network, active, instruction = 'Proceed calmly to nearest marked exit.') {
  network.emergencyOverride = Boolean(active);
  let screensAffected = 0;

  for (const screen of Object.values(network.screens)) {
    if (screen.online) {
      screen.mode = active ? SIGNAGE_MODES.EMERGENCY : SIGNAGE_MODES.MATCH_INFO;
      screen.message = active ? `EMERGENCY: ${instruction}` : 'Normal matchday operations resumed.';
      screen.updatedAt = new Date().toISOString();
      screensAffected += 1;
    }
  }

  return { emergencyOverride: network.emergencyOverride, screensAffected };
}

// ─── Signage Status Report ────────────────────────────────────────────────────

/**
 * Generate a digital signage network health & impression report.
 * @param {object} network
 * @returns {object} report
 */
export function generateSignageReport(network) {
  const list = Object.values(network.screens);
  return {
    venueId: network.venueId,
    generatedAt: new Date().toISOString(),
    totalScreens: list.length,
    onlineScreens: list.filter((s) => s.online).length,
    emergencyOverride: network.emergencyOverride,
    sponsorImpressions: { ...network.sponsorImpressions }
  };
}

// ─── Default Export ───────────────────────────────────────────────────────────

export default {
  DISPLAY_ZONES,
  SIGNAGE_MODES,
  createSignageNetwork,
  pushWayfindingUpdate,
  rotateSponsorSlot,
  setEmergencySignageOverride,
  generateSignageReport
};
