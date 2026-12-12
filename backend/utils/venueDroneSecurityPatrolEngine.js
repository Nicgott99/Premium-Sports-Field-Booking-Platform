/**
 * venueDroneSecurityPatrolEngine.js
 *
 * Automated stadium perimeter drone patrol, battery & return-to-dock (RTD)
 * telemetry, thermal/optical anomaly flagging, and airspace compliance engine.
 *
 * @module venueDroneSecurityPatrolEngine
 */

// ─── Patrol & Airspace Constants ──────────────────────────────────────────────

export const DRONE_STATUS = {
  DOCKED:       'DOCKED',
  PATROLLING:   'PATROLLING',
  RETURNING:    'RETURNING',
  CHARGING:     'CHARGING',
  MAINTENANCE:  'MAINTENANCE'
};

export const PATROL_SECTORS = {
  NORTH_PERIMETER: { id: 'NORTH_PERIMETER', label: 'North Perimeter & Turnstiles', altitudeM: 35 },
  SOUTH_PLAZA:     { id: 'SOUTH_PLAZA',     label: 'South Fan Plaza',              altitudeM: 40 },
  CAR_PARK_EAST:   { id: 'CAR_PARK_EAST',   label: 'East Car Park & Coaches',      altitudeM: 45 },
  ROOF_CANOPY:     { id: 'ROOF_CANOPY',     label: 'Stadium Roof & Floodlights',   altitudeM: 65 }
};

export const ANOMALY_SEVERITY = {
  LOW:      'LOW',
  MEDIUM:   'MEDIUM',
  HIGH:     'HIGH',
  CRITICAL: 'CRITICAL'
};

export const SAFETY_THRESHOLDS = {
  MIN_DISPATCH_BATTERY_PCT: 45,
  AUTO_RTD_BATTERY_PCT:     20,
  MAX_WIND_SPEED_KMH:       42
};

// ─── Fleet Initialization ─────────────────────────────────────────────────────

/**
 * Create a drone security patrol fleet for a venue.
 * @param {string} venueId
 * @param {Array<{ droneId: string, model?: string, batteryPct?: number }>} droneConfigs
 * @returns {object} fleet
 */
export function createDronePatrolFleet(venueId, droneConfigs = []) {
  const drones = {};

  for (const cfg of droneConfigs) {
    drones[cfg.droneId] = {
      droneId: cfg.droneId,
      model: cfg.model ?? 'AeroGuard-T4 Thermal',
      batteryPct: cfg.batteryPct ?? 100,
      status: DRONE_STATUS.DOCKED,
      currentSector: null,
      missionsCompleted: 0
    };
  }

  return {
    venueId,
    createdAt: new Date().toISOString(),
    airspaceClear: true,
    windSpeedKmh: 12,
    drones,
    anomalies: [],
    flightLogs: []
  };
}

// ─── Weather & Airspace Checks ────────────────────────────────────────────────

/**
 * Update ambient wind speed and airspace clearance status.
 * @param {object} fleet
 * @param {number} windSpeedKmh
 * @param {boolean} [airspaceClear=true]
 * @returns {{ flightSafe: boolean, reason: string }}
 */
export function updateAirspaceConditions(fleet, windSpeedKmh, airspaceClear = true) {
  fleet.windSpeedKmh = windSpeedKmh;
  fleet.airspaceClear = airspaceClear;

  if (!airspaceClear) {
    return { flightSafe: false, reason: 'Temporary flight restriction (TFR) active.' };
  }
  if (windSpeedKmh > SAFETY_THRESHOLDS.MAX_WIND_SPEED_KMH) {
    return {
      flightSafe: false,
      reason: `Wind speed ${windSpeedKmh} km/h exceeds ${SAFETY_THRESHOLDS.MAX_WIND_SPEED_KMH} km/h limit.`
    };
  }

  return { flightSafe: true, reason: 'Airspace and wind conditions nominal.' };
}

// ─── Patrol Dispatch & Telemetry ──────────────────────────────────────────────

/**
 * Launch a docked drone to patrol a perimeter sector.
 * @param {object} fleet
 * @param {string} droneId
 * @param {string} sectorId
 * @returns {{ launched: boolean, message: string, drone?: object }}
 */
export function dispatchDronePatrol(fleet, droneId, sectorId) {
  const drone = fleet.drones[droneId];
  const sector = PATROL_SECTORS[sectorId];

  if (!drone) {
    return { launched: false, message: `Drone ${droneId} not found.` };
  }
  if (!sector) {
    return { launched: false, message: `Unknown patrol sector: ${sectorId}.` };
  }
  if (!fleet.airspaceClear || fleet.windSpeedKmh > SAFETY_THRESHOLDS.MAX_WIND_SPEED_KMH) {
    return { launched: false, message: 'Launch aborted: unsafe airspace or wind conditions.' };
  }
  if (drone.status !== DRONE_STATUS.DOCKED) {
    return { launched: false, message: `Drone ${droneId} is currently ${drone.status}.` };
  }
  if (drone.batteryPct < SAFETY_THRESHOLDS.MIN_DISPATCH_BATTERY_PCT) {
    return {
      launched: false,
      message: `Battery ${drone.batteryPct}% below ${SAFETY_THRESHOLDS.MIN_DISPATCH_BATTERY_PCT}% dispatch minimum.`
    };
  }

  drone.status = DRONE_STATUS.PATROLLING;
  drone.currentSector = sectorId;

  fleet.flightLogs.push({
    type: 'LAUNCH',
    droneId,
    sectorId,
    altitudeM: sector.altitudeM,
    timestamp: new Date().toISOString()
  });

  return {
    launched: true,
    message: `${droneId} launched to ${sector.label} (${sector.altitudeM}m AGL).`,
    drone
  };
}

/**
 * Update drone battery telemetry; triggers auto Return-to-Dock (RTD) if low.
 * @param {object} fleet
 * @param {string} droneId
 * @param {number} newBatteryPct
 * @returns {{ rtdTriggered: boolean, status: string }}
 */
export function updateDroneTelemetry(fleet, droneId, newBatteryPct) {
  const drone = fleet.drones[droneId];
  if (!drone) {
    throw new Error(`Drone not found: ${droneId}`);
  }

  drone.batteryPct = Math.max(0, Math.min(100, newBatteryPct));

  if (
    drone.status === DRONE_STATUS.PATROLLING
    && drone.batteryPct <= SAFETY_THRESHOLDS.AUTO_RTD_BATTERY_PCT
  ) {
    drone.status = DRONE_STATUS.RETURNING;
    fleet.flightLogs.push({
      type: 'AUTO_RTD',
      droneId,
      batteryPct: drone.batteryPct,
      timestamp: new Date().toISOString()
    });
    return { rtdTriggered: true, status: drone.status };
  }

  return { rtdTriggered: false, status: drone.status };
}

/**
 * Dock a returning or patrolling drone and mark mission complete.
 * @param {object} fleet
 * @param {string} droneId
 * @returns {object} drone
 */
export function dockDrone(fleet, droneId) {
  const drone = fleet.drones[droneId];
  if (!drone) {
    throw new Error(`Drone not found: ${droneId}`);
  }

  if (drone.status === DRONE_STATUS.PATROLLING || drone.status === DRONE_STATUS.RETURNING) {
    drone.missionsCompleted += 1;
  }
  drone.status = DRONE_STATUS.DOCKED;
  drone.currentSector = null;
  return drone;
}

// ─── Anomaly Logging & Patrol Report ──────────────────────────────────────────

/**
 * Log a thermal or optical security anomaly detected during patrol.
 * @param {object} fleet
 * @param {object} alert - { droneId, sectorId, severity, description }
 * @returns {object} anomalyRecord
 */
export function reportPatrolAnomaly(fleet, alert) {
  const severity = ANOMALY_SEVERITY[alert.severity] ?? ANOMALY_SEVERITY.LOW;
  const anomaly = {
    anomalyId: `ANM-${String(fleet.anomalies.length + 1).padStart(4, '0')}`,
    droneId: alert.droneId,
    sectorId: alert.sectorId,
    severity,
    description: alert.description,
    resolved: false,
    detectedAt: new Date().toISOString()
  };

  fleet.anomalies.push(anomaly);
  return anomaly;
}

/**
 * Generate a matchday drone security patrol summary.
 * @param {object} fleet
 * @returns {object} report
 */
export function generatePatrolReport(fleet) {
  const droneList = Object.values(fleet.drones);
  const totalMissions = droneList.reduce((s, d) => s + d.missionsCompleted, 0);
  const openAnomalies = fleet.anomalies.filter((a) => !a.resolved).length;

  return {
    venueId: fleet.venueId,
    generatedAt: new Date().toISOString(),
    fleetSize: droneList.length,
    activePatrols: droneList.filter((d) => d.status === DRONE_STATUS.PATROLLING).length,
    totalMissionsCompleted: totalMissions,
    anomaliesDetected: fleet.anomalies.length,
    openAnomalies,
    windSpeedKmh: fleet.windSpeedKmh,
    airspaceClear: fleet.airspaceClear
  };
}

// ─── Default Export ───────────────────────────────────────────────────────────

export default {
  DRONE_STATUS,
  PATROL_SECTORS,
  ANOMALY_SEVERITY,
  SAFETY_THRESHOLDS,
  createDronePatrolFleet,
  updateAirspaceConditions,
  dispatchDronePatrol,
  updateDroneTelemetry,
  dockDrone,
  reportPatrolAnomaly,
  generatePatrolReport
};
