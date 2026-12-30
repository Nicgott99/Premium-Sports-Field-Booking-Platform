/**
 * venueFireSafetyComplianceEngine.js
 *
 * Stadium fire safety & emergency egress compliance engine managing
 * fire exit door checks, extinguisher pressure audits, evacuation drill
 * SLA verification, and pre-match Green Guide safety sign-off.
 *
 * @module venueFireSafetyComplianceEngine
 */

// ─── Safety Standards ─────────────────────────────────────────────────────────

export const GREEN_GUIDE_SLA = {
  MAX_EVACUATION_MINUTES: 8.0,
  MIN_EXIT_CLEARANCE_PCT: 100
};

export const EXIT_STATUS = {
  CLEAR:      'CLEAR',
  OBSTRUCTED: 'OBSTRUCTED',
  FAULT:      'FAULT'
};

// ─── Profile Initialization ───────────────────────────────────────────────────

/**
 * Create a matchday fire safety compliance profile.
 * @param {string} venueId
 * @param {Array<{ exitId: string, stand: string }>} exitConfigs
 * @returns {object} profile
 */
export function createFireSafetyProfile(venueId, exitConfigs = []) {
  const exits = {};
  for (const cfg of exitConfigs) {
    exits[cfg.exitId] = {
      exitId: cfg.exitId,
      stand: cfg.stand,
      status: EXIT_STATUS.CLEAR,
      lastCheckedAt: null
    };
  }

  return {
    venueId,
    createdAt: new Date().toISOString(),
    exits,
    extinguishersPassed: 0,
    extinguishersTotal: 0,
    drillMinutes: null,
    certificateIssued: false
  };
}

// ─── Pre-Match Inspections ────────────────────────────────────────────────────

/**
 * Record an emergency exit inspection result.
 * @param {object} profile
 * @param {string} exitId
 * @param {string} status
 * @returns {object} exit
 */
export function inspectEmergencyExit(profile, exitId, status) {
  const exit = profile.exits[exitId];
  if (!exit) {
    throw new Error(`Emergency exit not found: ${exitId}`);
  }
  if (!EXIT_STATUS[status]) {
    throw new Error(`Invalid exit status: ${status}`);
  }

  exit.status = status;
  exit.lastCheckedAt = new Date().toISOString();
  return exit;
}

/**
 * Log fire extinguisher pressure and seal inspection totals.
 * @param {object} profile
 * @param {number} passed
 * @param {number} total
 * @returns {{ passRatePct: number }}
 */
export function logExtinguisherAudit(profile, passed, total) {
  profile.extinguishersPassed = passed;
  profile.extinguishersTotal = total;
  const passRatePct = total > 0 ? parseFloat(((passed / total) * 100).toFixed(1)) : 0;
  return { passRatePct };
}

/**
 * Record timed evacuation drill duration and check against 8-minute SLA.
 * @param {object} profile
 * @param {number} durationMinutes
 * @returns {{ durationMinutes: number, slaMet: boolean }}
 */
export function recordEvacuationDrill(profile, durationMinutes) {
  profile.drillMinutes = durationMinutes;
  return {
    durationMinutes,
    slaMet: durationMinutes <= GREEN_GUIDE_SLA.MAX_EVACUATION_MINUTES
  };
}

// ─── Safety Certificate Sign-Off ──────────────────────────────────────────────

/**
 * Evaluate all fire safety checks and issue pre-match safety certificate if compliant.
 * @param {object} profile
 * @returns {object} signOffReport
 */
export function issueSafetyCertificate(profile) {
  const exitList = Object.values(profile.exits);
  const clearExits = exitList.filter((e) => e.status === EXIT_STATUS.CLEAR).length;
  const allExitsClear = exitList.length > 0 && clearExits === exitList.length;
  const extinguishersOk = profile.extinguishersTotal > 0
    && profile.extinguishersPassed === profile.extinguishersTotal;
  const drillOk = profile.drillMinutes !== null
    && profile.drillMinutes <= GREEN_GUIDE_SLA.MAX_EVACUATION_MINUTES;

  const compliant = allExitsClear && extinguishersOk && drillOk;
  profile.certificateIssued = compliant;

  return {
    venueId: profile.venueId,
    generatedAt: new Date().toISOString(),
    certificateIssued: compliant,
    exitsClear: `${clearExits}/${exitList.length}`,
    extinguishersPassed: `${profile.extinguishersPassed}/${profile.extinguishersTotal}`,
    drillMinutes: profile.drillMinutes
  };
}

// ─── Default Export ───────────────────────────────────────────────────────────

export default {
  GREEN_GUIDE_SLA,
  EXIT_STATUS,
  createFireSafetyProfile,
  inspectEmergencyExit,
  logExtinguisherAudit,
  recordEvacuationDrill,
  issueSafetyCertificate
};
