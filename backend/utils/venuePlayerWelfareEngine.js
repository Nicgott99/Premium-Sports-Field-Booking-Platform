/**
 * venuePlayerWelfareEngine.js
 *
 * Player welfare and sports medicine management engine.
 * Handles player health profiles, pre-match fitness assessments,
 * in-match injury logging, fatigue and hydration monitoring,
 * return-to-play clearance workflows, and squad availability reporting.
 * Aligned with FIFA/UEFA player welfare and medical protocols.
 *
 * @module venuePlayerWelfareEngine
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const INJURY_TYPES = {
  MUSCULAR:    'MUSCULAR',
  LIGAMENT:    'LIGAMENT',
  BONE:        'BONE',
  CONCUSSION:  'CONCUSSION',
  LACERATION:  'LACERATION',
  CONTUSION:   'CONTUSION',
  CRAMP:       'CRAMP',
  SPRAIN:      'SPRAIN',
  OTHER:       'OTHER',
};

export const INJURY_SEVERITY = {
  MINOR:    'MINOR',    // Expected return < 7 days
  MODERATE: 'MODERATE', // 7–28 days
  SEVERE:   'SEVERE',   // > 28 days
  SEASON_ENDING: 'SEASON_ENDING',
};

export const WELFARE_STATUS = {
  FIT:              'FIT',
  FIT_WITH_CAUTION: 'FIT_WITH_CAUTION',
  DOUBTFUL:         'DOUBTFUL',
  INJURED:          'INJURED',
  SUSPENDED:        'SUSPENDED',
  ILL:              'ILL',
};

export const CLEARANCE_STATUS = {
  NOT_REQUIRED:  'NOT_REQUIRED',
  PENDING:       'PENDING',
  CLEARED:       'CLEARED',
  NOT_CLEARED:   'NOT_CLEARED',
};

export const HYDRATION_STATUS = {
  OPTIMAL:     'OPTIMAL',    // ≥ 97% body weight
  ACCEPTABLE:  'ACCEPTABLE', // 95–97%
  DEHYDRATED:  'DEHYDRATED', // 93–95%
  SEVERELY_DEHYDRATED: 'SEVERELY_DEHYDRATED', // < 93%
};

// FIFA recommended thresholds
export const FATIGUE_THRESHOLDS = {
  LOW:      30,  // ≤ 30 — well-rested
  MODERATE: 60,  // 31–60 — manageable
  HIGH:     80,  // 61–80 — monitor carefully
  // > 80 — high injury risk, consider rest
};

// Minimum rest days between high-intensity matches
export const MIN_RECOVERY_DAYS = 3;

// Concussion protocol minimum stand-down days (FIFA CIDD)
export const CONCUSSION_STAND_DOWN_DAYS = 6;

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

/**
 * Validates a player welfare profile.
 * @param {Object} profile
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateProfile(profile) {
  const errors = [];
  if (!profile || typeof profile !== 'object') return { valid: false, errors: ['Profile must be a non-null object.'] };
  if (!profile.playerId   || typeof profile.playerId   !== 'string') errors.push('playerId must be a non-empty string.');
  if (!profile.playerName || typeof profile.playerName !== 'string') errors.push('playerName must be a non-empty string.');
  if (!profile.squadNumber || !Number.isInteger(profile.squadNumber) || profile.squadNumber < 1) {
    errors.push('squadNumber must be a positive integer.');
  }
  if (!profile.position   || typeof profile.position   !== 'string') errors.push('position must be a non-empty string.');
  if (typeof profile.baselineWeightKg !== 'number' || profile.baselineWeightKg <= 0) {
    errors.push('baselineWeightKg must be a positive number.');
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Validates an injury report.
 * @param {Object} report
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateInjuryReport(report) {
  const errors = [];
  if (!report || typeof report !== 'object') return { valid: false, errors: ['Injury report must be a non-null object.'] };
  if (!report.playerId     || typeof report.playerId     !== 'string') errors.push('playerId must be a non-empty string.');
  if (!Object.values(INJURY_TYPES).includes(report.injuryType)) {
    errors.push(`injuryType must be one of: ${Object.values(INJURY_TYPES).join(', ')}.`);
  }
  if (!Object.values(INJURY_SEVERITY).includes(report.severity)) {
    errors.push(`severity must be one of: ${Object.values(INJURY_SEVERITY).join(', ')}.`);
  }
  if (!report.bodyPart   || typeof report.bodyPart   !== 'string') errors.push('bodyPart must be a non-empty string.');
  if (!report.occurredAt || isNaN(new Date(report.occurredAt).getTime())) {
    errors.push('occurredAt must be a valid ISO 8601 datetime string.');
  }
  return { valid: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// Player profile management
// ---------------------------------------------------------------------------

/**
 * Creates a new player welfare profile.
 * @param {Object} params
 * @returns {Object} Player welfare profile
 */
export function createProfile(params) {
  const v = validateProfile(params);
  if (!v.valid) throw new Error(`Invalid profile: ${v.errors.join('; ')}`);

  return {
    playerId:          params.playerId,
    playerName:        params.playerName,
    squadNumber:       params.squadNumber,
    position:          params.position,
    baselineWeightKg:  params.baselineWeightKg,
    welfareStatus:     WELFARE_STATUS.FIT,
    clearanceStatus:   CLEARANCE_STATUS.NOT_REQUIRED,
    fatigueScore:      0,
    currentWeightKg:   params.baselineWeightKg,
    hydrationStatus:   HYDRATION_STATUS.OPTIMAL,
    activeInjuries:    [],
    injuryHistory:     [],
    lastMatchAt:       null,
    matchMinutesYTD:   0,
    clearanceNotes:    '',
    createdAt:         new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Fatigue scoring
// ---------------------------------------------------------------------------

/**
 * Calculates a fatigue score (0–100) based on recent match load and recovery.
 * Higher score = more fatigued.
 * @param {number} matchMinutesLast7Days
 * @param {number} daysSinceLastMatch
 * @param {number} consecutiveMatchDays - Number of days with matches in last 14 days
 * @returns {{ score: number, level: string }}
 */
export function calcFatigueScore(matchMinutesLast7Days, daysSinceLastMatch, consecutiveMatchDays = 0) {
  if (matchMinutesLast7Days < 0 || daysSinceLastMatch < 0) {
    throw new Error('All inputs must be non-negative numbers.');
  }

  // Base score from minutes played
  const minuteLoad = Math.min(100, (matchMinutesLast7Days / 450) * 70);

  // Recovery bonus (reduces score)
  const recoveryFactor = Math.min(1, daysSinceLastMatch / MIN_RECOVERY_DAYS);
  const recoveryReduction = recoveryFactor * 20;

  // Consecutive-match penalty
  const consecutivePenalty = Math.min(30, consecutiveMatchDays * 5);

  const score = Math.round(Math.max(0, Math.min(100, minuteLoad - recoveryReduction + consecutivePenalty)));

  let level;
  if (score > FATIGUE_THRESHOLDS.HIGH) {
    level = 'HIGH';
  } else if (score > FATIGUE_THRESHOLDS.MODERATE) {
    level = 'MODERATE';
  } else if (score > FATIGUE_THRESHOLDS.LOW) {
    level = 'LOW';
  } else {
    level = 'RESTED';
  }

  return { score, level };
}

// ---------------------------------------------------------------------------
// Hydration monitoring
// ---------------------------------------------------------------------------

/**
 * Evaluates hydration status from pre/post-session weight.
 * @param {number} baselineWeightKg - Rested bodyweight
 * @param {number} currentWeightKg  - Current bodyweight
 * @returns {{ status: string, weightLossKg: number, weightLossPct: number }}
 */
export function evaluateHydration(baselineWeightKg, currentWeightKg) {
  if (baselineWeightKg <= 0) throw new Error('baselineWeightKg must be a positive number.');
  if (currentWeightKg < 0)  throw new Error('currentWeightKg must be a non-negative number.');

  const weightLossKg  = Math.round((baselineWeightKg - currentWeightKg) * 100) / 100;
  const retainedPct   = Math.round((currentWeightKg / baselineWeightKg) * 1000) / 10;
  const weightLossPct = Math.round((weightLossKg / baselineWeightKg) * 1000) / 10;

  let status;
  if (retainedPct >= 97) {
    status = HYDRATION_STATUS.OPTIMAL;
  } else if (retainedPct >= 95) {
    status = HYDRATION_STATUS.ACCEPTABLE;
  } else if (retainedPct >= 93) {
    status = HYDRATION_STATUS.DEHYDRATED;
  } else {
    status = HYDRATION_STATUS.SEVERELY_DEHYDRATED;
  }

  return { status, weightLossKg, weightLossPct };
}

/**
 * Updates a player profile with a new hydration reading.
 * @param {Object} profile
 * @param {number} currentWeightKg
 * @returns {Object} Updated profile
 */
export function updateHydration(profile, currentWeightKg) {
  const hydration = evaluateHydration(profile.baselineWeightKg, currentWeightKg);

  let welfareStatus = profile.welfareStatus;
  if (
    hydration.status === HYDRATION_STATUS.SEVERELY_DEHYDRATED &&
    profile.welfareStatus === WELFARE_STATUS.FIT
  ) {
    welfareStatus = WELFARE_STATUS.FIT_WITH_CAUTION;
  }

  return {
    ...profile,
    currentWeightKg,
    hydrationStatus: hydration.status,
    welfareStatus,
  };
}

// ---------------------------------------------------------------------------
// Injury management
// ---------------------------------------------------------------------------

/**
 * Logs an injury report and updates the player profile.
 * @param {Object} profile
 * @param {Object} reportParams
 * @returns {{ profile: Object, injury: Object }}
 */
export function logInjury(profile, reportParams) {
  const v = validateInjuryReport({ ...reportParams, playerId: profile.playerId });
  if (!v.valid) throw new Error(`Invalid injury report: ${v.errors.join('; ')}`);

  const isConcussion = reportParams.injuryType === INJURY_TYPES.CONCUSSION;

  const injury = {
    injuryId:       `INJ-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
    playerId:       profile.playerId,
    injuryType:     reportParams.injuryType,
    severity:       reportParams.severity,
    bodyPart:       reportParams.bodyPart,
    description:    reportParams.description || '',
    occurredAt:     reportParams.occurredAt,
    estimatedReturnDays: estimateReturnDays(reportParams.severity, isConcussion),
    clearanceRequired: reportParams.severity !== INJURY_SEVERITY.MINOR || isConcussion,
    resolvedAt:     null,
    loggedAt:       new Date().toISOString(),
  };

  const updatedProfile = {
    ...profile,
    welfareStatus:   WELFARE_STATUS.INJURED,
    clearanceStatus: injury.clearanceRequired ? CLEARANCE_STATUS.PENDING : CLEARANCE_STATUS.NOT_REQUIRED,
    activeInjuries:  [...profile.activeInjuries, injury],
  };

  return { profile: updatedProfile, injury };
}

/**
 * Estimates expected return days based on severity.
 * @param {string} severity
 * @param {boolean} isConcussion
 * @returns {number}
 */
export function estimateReturnDays(severity, isConcussion = false) {
  if (isConcussion) return Math.max(CONCUSSION_STAND_DOWN_DAYS, 7);
  const map = {
    [INJURY_SEVERITY.MINOR]:         5,
    [INJURY_SEVERITY.MODERATE]:      21,
    [INJURY_SEVERITY.SEVERE]:        56,
    [INJURY_SEVERITY.SEASON_ENDING]: 180,
  };
  return map[severity] ?? 7;
}

/**
 * Marks an injury as resolved and updates profile clearance status.
 * @param {Object} profile
 * @param {string} injuryId
 * @param {string} [notes]
 * @returns {Object} Updated profile
 */
export function resolveInjury(profile, injuryId, notes = '') {
  const injury = profile.activeInjuries.find((i) => i.injuryId === injuryId);
  if (!injury) throw new Error(`Injury "${injuryId}" not found in active injuries.`);

  const resolvedInjury    = { ...injury, resolvedAt: new Date().toISOString() };
  const remainingInjuries = profile.activeInjuries.filter((i) => i.injuryId !== injuryId);

  const newWelfareStatus = remainingInjuries.length > 0 ? WELFARE_STATUS.INJURED : WELFARE_STATUS.FIT_WITH_CAUTION;
  const newClearance     = remainingInjuries.length > 0 ? CLEARANCE_STATUS.PENDING : CLEARANCE_STATUS.PENDING;

  return {
    ...profile,
    activeInjuries:  remainingInjuries,
    injuryHistory:   [...profile.injuryHistory, resolvedInjury],
    welfareStatus:   newWelfareStatus,
    clearanceStatus: newClearance,
    clearanceNotes:  notes,
  };
}

// ---------------------------------------------------------------------------
// Medical clearance
// ---------------------------------------------------------------------------

/**
 * Grants medical clearance to a player.
 * @param {Object} profile
 * @param {string} clearedBy - Medical officer name
 * @param {string} [notes]
 * @returns {Object} Updated profile
 */
export function grantClearance(profile, clearedBy, notes = '') {
  if (!clearedBy || typeof clearedBy !== 'string') throw new Error('clearedBy must be a non-empty string.');
  if (profile.activeInjuries.length > 0) {
    throw new Error('Cannot grant clearance while player has active unresolved injuries.');
  }
  return {
    ...profile,
    welfareStatus:   WELFARE_STATUS.FIT,
    clearanceStatus: CLEARANCE_STATUS.CLEARED,
    clearanceNotes:  `Cleared by ${clearedBy}${notes ? ': ' + notes : ''}. Cleared at ${new Date().toISOString()}`,
  };
}

/**
 * Withholds medical clearance.
 * @param {Object} profile
 * @param {string} reason
 * @returns {Object} Updated profile
 */
export function witholdClearance(profile, reason) {
  if (!reason || typeof reason !== 'string') throw new Error('reason must be a non-empty string.');
  return {
    ...profile,
    welfareStatus:   WELFARE_STATUS.DOUBTFUL,
    clearanceStatus: CLEARANCE_STATUS.NOT_CLEARED,
    clearanceNotes:  reason,
  };
}

// ---------------------------------------------------------------------------
// Pre-match fitness assessment
// ---------------------------------------------------------------------------

/**
 * Runs a pre-match fitness check for a player.
 * @param {Object} profile
 * @param {Object} matchParams
 * @param {string} matchParams.matchKickoffAt
 * @param {number} matchParams.matchMinutesLast7Days
 * @param {number} matchParams.consecutiveMatchDays
 * @returns {Object} Fitness assessment result
 */
export function runPreMatchAssessment(profile, matchParams) {
  const { matchKickoffAt, matchMinutesLast7Days = 0, consecutiveMatchDays = 0 } = matchParams;

  const daysSinceLast = profile.lastMatchAt
    ? Math.max(0, (new Date(matchKickoffAt) - new Date(profile.lastMatchAt)) / (1000 * 60 * 60 * 24))
    : 999;

  const fatigue    = calcFatigueScore(matchMinutesLast7Days, daysSinceLast, consecutiveMatchDays);
  const hydration  = evaluateHydration(profile.baselineWeightKg, profile.currentWeightKg);

  const flags = [];
  if (profile.welfareStatus === WELFARE_STATUS.INJURED)              flags.push('Active injury recorded.');
  if (profile.clearanceStatus === CLEARANCE_STATUS.NOT_CLEARED)      flags.push('Medical clearance withheld.');
  if (profile.clearanceStatus === CLEARANCE_STATUS.PENDING)          flags.push('Clearance pending sign-off.');
  if (fatigue.level === 'HIGH')                                       flags.push(`High fatigue score (${fatigue.score}/100).`);
  if (hydration.status === HYDRATION_STATUS.DEHYDRATED)              flags.push('Player is dehydrated.');
  if (hydration.status === HYDRATION_STATUS.SEVERELY_DEHYDRATED)     flags.push('Player is SEVERELY dehydrated — do not play.');
  if (daysSinceLast < MIN_RECOVERY_DAYS && daysSinceLast < 999)      flags.push(`Only ${Math.round(daysSinceLast * 10) / 10} recovery days since last match (min ${MIN_RECOVERY_DAYS}).`);

  const availableToPlay = flags.length === 0 ||
    (flags.length === 1 && fatigue.level === 'MODERATE' && profile.welfareStatus === WELFARE_STATUS.FIT);

  return {
    assessmentId:    `ASSESS-${Date.now()}`,
    playerId:        profile.playerId,
    playerName:      profile.playerName,
    assessedAt:      new Date().toISOString(),
    welfareStatus:   profile.welfareStatus,
    clearanceStatus: profile.clearanceStatus,
    fatigueScore:    fatigue.score,
    fatigueLevel:    fatigue.level,
    hydrationStatus: hydration.status,
    weightLossPct:   hydration.weightLossPct,
    daysSinceLastMatch: daysSinceLast === 999 ? null : Math.round(daysSinceLast * 10) / 10,
    flags,
    availableToPlay,
    recommendation: (() => {
      if (!availableToPlay) return 'NOT AVAILABLE — address flags before selection';
      if (fatigue.level === 'MODERATE') return 'AVAILABLE — monitor during match';
      return 'AVAILABLE — full selection';
    })(),
  };
}

// ---------------------------------------------------------------------------
// Squad availability report
// ---------------------------------------------------------------------------

/**
 * Builds a squad availability report from multiple player assessments.
 * @param {Object[]} assessments - Array of pre-match assessment results
 * @param {string}   matchId
 * @returns {Object} Squad report
 */
export function buildSquadReport(assessments, matchId) {
  if (!Array.isArray(assessments)) throw new Error('assessments must be an array.');

  const available    = assessments.filter((a) => a.availableToPlay);
  const unavailable  = assessments.filter((a) => !a.availableToPlay);
  const highFatigue  = assessments.filter((a) => a.fatigueLevel === 'HIGH');
  const dehydrated   = assessments.filter((a) =>
    a.hydrationStatus === HYDRATION_STATUS.DEHYDRATED ||
    a.hydrationStatus === HYDRATION_STATUS.SEVERELY_DEHYDRATED,
  );

  return {
    reportId:         `SQDRPT-${Date.now()}`,
    matchId:          matchId || null,
    generatedAt:      new Date().toISOString(),
    totalAssessed:    assessments.length,
    availableCount:   available.length,
    unavailableCount: unavailable.length,
    highFatigueCount: highFatigue.length,
    dehydratedCount:  dehydrated.length,
    available:        available.map((a) => ({ playerId: a.playerId, playerName: a.playerName, recommendation: a.recommendation })),
    unavailable:      unavailable.map((a) => ({ playerId: a.playerId, playerName: a.playerName, flags: a.flags })),
  };
}

// ---------------------------------------------------------------------------
// Default export
// ---------------------------------------------------------------------------

export default {
  INJURY_TYPES,
  INJURY_SEVERITY,
  WELFARE_STATUS,
  CLEARANCE_STATUS,
  HYDRATION_STATUS,
  FATIGUE_THRESHOLDS,
  MIN_RECOVERY_DAYS,
  CONCUSSION_STAND_DOWN_DAYS,
  validateProfile,
  validateInjuryReport,
  createProfile,
  calcFatigueScore,
  evaluateHydration,
  updateHydration,
  logInjury,
  estimateReturnDays,
  resolveInjury,
  grantClearance,
  witholdClearance,
  runPreMatchAssessment,
  buildSquadReport,
};
