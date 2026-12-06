/**
 * pitchGoalLineDetectionEngine.js
 *
 * FIFA Quality Pro Goal-Line Technology (GLT) simulation and verification engine.
 * Manages 7-camera optical triangulation per goal mouth, ball-crossing threshold
 * calculation (full circumference past goal line), referee watch haptic alert
 * dispatch (<1s latency SLA), pre-match calibration tests, and incident audits.
 *
 * @module pitchGoalLineDetectionEngine
 */

// ─── FIFA Quality Pro GLT Constants ───────────────────────────────────────────

export const FIFA_GLT_STANDARDS = {
  MIN_CAMERAS_PER_GOAL: 7,
  MAX_ALERT_LATENCY_MS: 1000,
  MAX_TOLERANCE_MM:     15,
  BALL_RADIUS_MM:       110,   // Size 5 FIFA ball (~220mm diameter)
  GOAL_LINE_WIDTH_MM:   120
};

export const GOAL_ENDS = ['NORTH_GOAL', 'SOUTH_GOAL'];

export const GLT_STATUS = {
  UNINITIALIZED: 'UNINITIALIZED',
  CALIBRATED:    'CALIBRATED',
  ACTIVE:        'ACTIVE',
  FAULT:         'FAULT'
};

export const VERDICT_TYPES = {
  GOAL:    'GOAL',
  NO_GOAL: 'NO_GOAL',
  OCCLUDED:'OCCLUDED'
};

// ─── System Initialization ────────────────────────────────────────────────────

/**
 * Initialize a GLT system for a match pitch.
 * @param {string} matchId
 * @param {object} [options]
 * @returns {object} gltSystem
 */
export function createGltSystem(matchId, options = {}) {
  const camerasPerGoal = options.camerasPerGoal ?? FIFA_GLT_STANDARDS.MIN_CAMERAS_PER_GOAL;
  const goals = {};

  for (const end of GOAL_ENDS) {
    const cameras = [];
    for (let i = 1; i <= camerasPerGoal; i += 1) {
      cameras.push({
        cameraId: `${end}-CAM-${i}`,
        online: true,
        fps: options.fps ?? 500,
        errorMm: 2.5
      });
    }
    goals[end] = {
      goalEnd: end,
      status: GLT_STATUS.UNINITIALIZED,
      cameras,
      lastCalibratedAt: null
    };
  }

  return {
    matchId,
    createdAt: new Date().toISOString(),
    goals,
    refereeWatches: [
      { role: 'REFEREE',      watchId: 'WATCH-REF-01', paired: true, lastAlertAt: null },
      { role: 'ASSISTANT_1',  watchId: 'WATCH-AR1-02', paired: true, lastAlertAt: null },
      { role: 'ASSISTANT_2',  watchId: 'WATCH-AR2-03', paired: true, lastAlertAt: null },
      { role: 'FOURTH_OFFICIAL', watchId: 'WATCH-4TH-04', paired: true, lastAlertAt: null }
    ],
    incidents: [],
    calibrationLogs: []
  };
}

// ─── Pre-Match Optical Calibration ────────────────────────────────────────────

/**
 * Run pre-match FIFA Quality Pro optical calibration for a goal end.
 * @param {object} gltSystem
 * @param {string} goalEnd
 * @param {number} [measuredErrorMm=3.2]
 * @returns {object} calibrationResult
 */
export function calibrateGoalEnd(gltSystem, goalEnd, measuredErrorMm = 3.2) {
  const goal = gltSystem.goals[goalEnd];
  if (!goal) {
    throw new Error(`Unknown goal end: ${goalEnd}`);
  }

  const onlineCameras = goal.cameras.filter((c) => c.online).length;
  const hasMinCameras = onlineCameras >= FIFA_GLT_STANDARDS.MIN_CAMERAS_PER_GOAL;
  const withinTolerance = measuredErrorMm <= FIFA_GLT_STANDARDS.MAX_TOLERANCE_MM;
  const passed = hasMinCameras && withinTolerance;

  goal.status = passed ? GLT_STATUS.CALIBRATED : GLT_STATUS.FAULT;
  goal.lastCalibratedAt = new Date().toISOString();

  const logEntry = {
    goalEnd,
    onlineCameras,
    measuredErrorMm,
    passed,
    timestamp: goal.lastCalibratedAt
  };
  gltSystem.calibrationLogs.push(logEntry);

  return logEntry;
}

/**
 * Activate GLT for live matchday operation once both goal ends are calibrated.
 * @param {object} gltSystem
 * @returns {{ active: boolean, message: string }}
 */
export function activateMatchGlt(gltSystem) {
  for (const end of GOAL_ENDS) {
    if (gltSystem.goals[end].status !== GLT_STATUS.CALIBRATED) {
      return {
        active: false,
        message: `Cannot activate GLT: ${end} status is ${gltSystem.goals[end].status}.`
      };
    }
  }

  for (const end of GOAL_ENDS) {
    gltSystem.goals[end].status = GLT_STATUS.ACTIVE;
  }

  return {
    active: true,
    message: `GLT active for match ${gltSystem.matchId} (7-camera optical tracking online).`
  };
}

// ─── Ball-Crossing Evaluation & Watch Dispatch ────────────────────────────────

/**
 * Evaluate whether the whole ball has crossed the goal line.
 * @param {number} centerPastLineMm - positive = ball center past back edge of goal line
 * @param {number} [visibleCameras=7]
 * @returns {{ verdict: string, clearanceMm: number, confidencePct: number }}
 */
export function evaluateBallCrossing(centerPastLineMm, visibleCameras = 7) {
  if (visibleCameras < 2) {
    return {
      verdict: VERDICT_TYPES.OCCLUDED,
      clearanceMm: 0,
      confidencePct: 0
    };
  }

  // Whole ball must cross the goal line: centerPastLineMm >= BALL_RADIUS_MM
  const clearanceMm = parseFloat((centerPastLineMm - FIFA_GLT_STANDARDS.BALL_RADIUS_MM).toFixed(1));
  const verdict = clearanceMm >= 0 ? VERDICT_TYPES.GOAL : VERDICT_TYPES.NO_GOAL;
  const confidencePct = parseFloat(Math.min(99.9, 82 + visibleCameras * 2.5).toFixed(1));

  return { verdict, clearanceMm, confidencePct };
}

/**
 * Process a goal-mouth incident and dispatch haptic alerts to referee watches if GOAL.
 * @param {object} gltSystem
 * @param {object} telemetry - { goalEnd, minute, centerPastLineMm, visibleCameras?, latencyMs? }
 * @returns {object} incidentRecord
 */
export function processGoalLineIncident(gltSystem, telemetry) {
  const goal = gltSystem.goals[telemetry.goalEnd];
  if (!goal) {
    throw new Error(`Unknown goal end: ${telemetry.goalEnd}`);
  }

  const visibleCameras = telemetry.visibleCameras ?? goal.cameras.filter((c) => c.online).length;
  const latencyMs = telemetry.latencyMs ?? 420;
  const evaluation = evaluateBallCrossing(telemetry.centerPastLineMm, visibleCameras);

  let watchesNotified = 0;
  if (evaluation.verdict === VERDICT_TYPES.GOAL) {
    const now = new Date().toISOString();
    for (const watch of gltSystem.refereeWatches) {
      if (watch.paired) {
        watch.lastAlertAt = now;
        watchesNotified += 1;
      }
    }
  }

  const incident = {
    incidentId: `GLT-${String(gltSystem.incidents.length + 1).padStart(4, '0')}`,
    goalEnd: telemetry.goalEnd,
    minute: telemetry.minute,
    centerPastLineMm: telemetry.centerPastLineMm,
    clearanceMm: evaluation.clearanceMm,
    verdict: evaluation.verdict,
    confidencePct: evaluation.confidencePct,
    latencyMs,
    slaCompliant: latencyMs <= FIFA_GLT_STANDARDS.MAX_ALERT_LATENCY_MS,
    watchesNotified,
    recordedAt: new Date().toISOString()
  };

  gltSystem.incidents.push(incident);
  return incident;
}

// ─── Match GLT Audit Report ───────────────────────────────────────────────────

/**
 * Generate a post-match FIFA Quality Pro GLT audit report.
 * @param {object} gltSystem
 * @returns {object} report
 */
export function generateGltAuditReport(gltSystem) {
  const totalIncidents = gltSystem.incidents.length;
  const goalsAwarded = gltSystem.incidents.filter((i) => i.verdict === VERDICT_TYPES.GOAL).length;
  const avgLatencyMs = totalIncidents > 0
    ? Math.round(gltSystem.incidents.reduce((s, i) => s + i.latencyMs, 0) / totalIncidents)
    : 0;
  const slaBreaches = gltSystem.incidents.filter((i) => !i.slaCompliant).length;

  return {
    matchId: gltSystem.matchId,
    generatedAt: new Date().toISOString(),
    goalEnds: Object.fromEntries(
      Object.entries(gltSystem.goals).map(([end, g]) => [
        end,
        { status: g.status, onlineCameras: g.cameras.filter((c) => c.online).length }
      ])
    ),
    summary: {
      totalIncidents,
      goalsAwarded,
      noGoals: gltSystem.incidents.filter((i) => i.verdict === VERDICT_TYPES.NO_GOAL).length,
      avgLatencyMs,
      slaBreaches
    }
  };
}

// ─── Default Export ───────────────────────────────────────────────────────────

export default {
  FIFA_GLT_STANDARDS,
  GOAL_ENDS,
  GLT_STATUS,
  VERDICT_TYPES,
  createGltSystem,
  calibrateGoalEnd,
  activateMatchGlt,
  evaluateBallCrossing,
  processGoalLineIncident,
  generateGltAuditReport
};
