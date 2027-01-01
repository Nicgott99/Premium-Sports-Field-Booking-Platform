/**
 * venueAntiDopingControlEngine.js
 *
 * WADA / UEFA-aligned matchday anti-doping control station engine managing
 * player selection, chaperone escort assignment, A/B sample bottle seal
 * chain-of-custody, and lab courier dispatch reporting.
 *
 * @module venueAntiDopingControlEngine
 */

// ─── Anti-Doping Constants ────────────────────────────────────────────────────

export const SAMPLE_TYPES = {
  URINE: 'URINE',
  BLOOD: 'BLOOD'
};

export const TEST_STATUS = {
  NOTIFIED:        'NOTIFIED',
  IN_CHAPERONE:    'IN_CHAPERONE',
  SAMPLE_PROVIDED: 'SAMPLE_PROVIDED',
  SEALED_FOR_LAB:  'SEALED_FOR_LAB'
};

// ─── Station Initialization ───────────────────────────────────────────────────

/**
 * Create a matchday anti-doping control station registry.
 * @param {string} matchId
 * @param {object} [config]
 * @returns {object} station
 */
export function createDopingControlStation(matchId, config = {}) {
  return {
    matchId,
    createdAt: new Date().toISOString(),
    dopingControlOfficer: config.dopingControlOfficer ?? 'Dr. Nadia Karim',
    labDestination: config.labDestination ?? 'WADA Accredited Lab — London',
    selections: {},
    courierDispatched: false
  };
}

// ─── Player Selection & Chaperone Assignment ──────────────────────────────────

/**
 * Register a player selected for post-match doping control.
 * @param {object} station
 * @param {object} selection - { playerId, playerName, team, chaperoneName, sampleType? }
 * @returns {object} record
 */
export function selectPlayerForTesting(station, selection) {
  const sampleType = SAMPLE_TYPES[selection.sampleType] ?? SAMPLE_TYPES.URINE;
  const record = {
    caseId: `ADC-${String(Object.keys(station.selections).length + 1).padStart(4, '0')}`,
    playerId: selection.playerId,
    playerName: selection.playerName,
    team: selection.team,
    chaperoneName: selection.chaperoneName,
    sampleType,
    status: TEST_STATUS.NOTIFIED,
    bottleACode: null,
    bottleBCode: null,
    notifiedAt: new Date().toISOString(),
    sealedAt: null
  };

  station.selections[record.caseId] = record;
  return record;
}

/**
 * Mark a selected player as under active chaperone escort.
 * @param {object} station
 * @param {string} caseId
 * @returns {object} record
 */
export function startChaperoneEscort(station, caseId) {
  const record = station.selections[caseId];
  if (!record) {
    throw new Error(`Doping control case not found: ${caseId}`);
  }
  record.status = TEST_STATUS.IN_CHAPERONE;
  return record;
}

// ─── Sample Sealing & Lab Dispatch ────────────────────────────────────────────

/**
 * Record A/B sample bottle seal codes and mark ready for WADA lab courier.
 * @param {object} station
 * @param {string} caseId
 * @param {string} bottleACode
 * @param {string} bottleBCode
 * @returns {object} record
 */
export function sealSampleBottles(station, caseId, bottleACode, bottleBCode) {
  const record = station.selections[caseId];
  if (!record) {
    throw new Error(`Doping control case not found: ${caseId}`);
  }
  if (!bottleACode || !bottleBCode || bottleACode === bottleBCode) {
    throw new Error('Distinct Bottle A and Bottle B seal codes are required.');
  }

  record.bottleACode = bottleACode;
  record.bottleBCode = bottleBCode;
  record.status = TEST_STATUS.SEALED_FOR_LAB;
  record.sealedAt = new Date().toISOString();
  return record;
}

/**
 * Generate a matchday anti-doping chain-of-custody report.
 * @param {object} station
 * @returns {object} report
 */
export function generateDopingControlReport(station) {
  const list = Object.values(station.selections);
  const sealedCount = list.filter((r) => r.status === TEST_STATUS.SEALED_FOR_LAB).length;

  return {
    matchId: station.matchId,
    dopingControlOfficer: station.dopingControlOfficer,
    labDestination: station.labDestination,
    totalSelected: list.length,
    sealedForLab: sealedCount,
    pendingCollection: list.length - sealedCount,
    allSamplesSealed: list.length > 0 && sealedCount === list.length
  };
}

// ─── Default Export ───────────────────────────────────────────────────────────

export default {
  SAMPLE_TYPES,
  TEST_STATUS,
  createDopingControlStation,
  selectPlayerForTesting,
  startChaperoneEscort,
  sealSampleBottles,
  generateDopingControlReport
};
