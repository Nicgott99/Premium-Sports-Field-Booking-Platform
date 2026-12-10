/**
 * matchDayTransportCoordinatorEngine.js
 *
 * Matchday spectator shuttle, park-and-ride headway, team coach convoy,
 * and post-match egress surge clearance coordinator for sports venues.
 *
 * @module matchDayTransportCoordinatorEngine
 */

// ─── Transport Definitions ────────────────────────────────────────────────────

export const VEHICLE_TYPES = {
  ELECTRIC_SHUTTLE: { id: 'ELECTRIC_SHUTTLE', label: 'Electric Fan Shuttle', capacity: 60,  zeroEmission: true },
  PARK_RIDE_BUS:    { id: 'PARK_RIDE_BUS',    label: 'Park & Ride Coach',    capacity: 52,  zeroEmission: false },
  TEAM_COACH:       { id: 'TEAM_COACH',       label: 'Team Luxury Coach',    capacity: 45,  zeroEmission: false },
  OFFICIAL_MPV:     { id: 'OFFICIAL_MPV',     label: 'Match Official MPV',   capacity: 6,   zeroEmission: true }
};

export const ROUTE_STATUS = {
  SCHEDULED: 'SCHEDULED',
  ACTIVE:    'ACTIVE',
  DELAYED:   'DELAYED',
  COMPLETED: 'COMPLETED'
};

export const CONVOY_PRIORITY = {
  TEAM_HOME:       1,
  TEAM_AWAY:       2,
  MATCH_OFFICIALS: 3,
  VIP_TRANSFER:    4
};

// ─── Coordinator Initialization ───────────────────────────────────────────────

/**
 * Create a matchday transport coordinator state.
 * @param {string} matchId
 * @param {object} [config]
 * @returns {object} coordinator
 */
export function createTransportCoordinator(matchId, config = {}) {
  return {
    matchId,
    createdAt: new Date().toISOString(),
    targetEgressMinutes: config.targetEgressMinutes ?? 45,
    routes: {},
    convoys: [],
    dispatches: [],
    totalPassengersMoved: 0
  };
}

// ─── Shuttle & Park-and-Ride Routes ───────────────────────────────────────────

/**
 * Register a spectator shuttle or park-and-ride route.
 * @param {object} coordinator
 * @param {object} routeConfig - { routeId, origin, destination, vehicleType, fleetCount, headwayMinutes }
 * @returns {object} route
 */
export function registerShuttleRoute(coordinator, routeConfig) {
  const vehicle = VEHICLE_TYPES[routeConfig.vehicleType];
  if (!vehicle) {
    throw new Error(`Unknown vehicle type: ${routeConfig.vehicleType}`);
  }

  const route = {
    routeId: routeConfig.routeId,
    origin: routeConfig.origin,
    destination: routeConfig.destination,
    vehicleType: routeConfig.vehicleType,
    vehicleCapacity: vehicle.capacity,
    zeroEmission: vehicle.zeroEmission,
    fleetCount: routeConfig.fleetCount ?? 4,
    headwayMinutes: routeConfig.headwayMinutes ?? 10,
    tripsCompleted: 0,
    passengersMoved: 0,
    status: ROUTE_STATUS.ACTIVE
  };

  coordinator.routes[route.routeId] = route;
  return route;
}

/**
 * Dispatch a shuttle trip on a registered route and record passenger load.
 * @param {object} coordinator
 * @param {string} routeId
 * @param {number} passengers
 * @returns {object} dispatchRecord
 */
export function dispatchShuttleTrip(coordinator, routeId, passengers) {
  const route = coordinator.routes[routeId];
  if (!route) {
    throw new Error(`Route not found: ${routeId}`);
  }
  if (passengers < 0) {
    throw new Error('Passenger count cannot be negative');
  }

  const boarded = Math.min(passengers, route.vehicleCapacity);
  const loadFactorPct = parseFloat(((boarded / route.vehicleCapacity) * 100).toFixed(1));

  route.tripsCompleted += 1;
  route.passengersMoved += boarded;
  coordinator.totalPassengersMoved += boarded;

  const record = {
    dispatchId: `TRP-${String(coordinator.dispatches.length + 1).padStart(4, '0')}`,
    routeId,
    boarded,
    overflow: Math.max(0, passengers - boarded),
    loadFactorPct,
    dispatchedAt: new Date().toISOString()
  };

  coordinator.dispatches.push(record);
  return record;
}

// ─── Team & Official Convoy Scheduling ────────────────────────────────────────

/**
 * Schedule a police-escorted or priority stadium arrival convoy.
 * @param {object} coordinator
 * @param {object} convoyInfo - { label, priorityKey, etaMinutes, gateId }
 * @returns {object} convoy
 */
export function scheduleTeamConvoy(coordinator, convoyInfo) {
  const priority = CONVOY_PRIORITY[convoyInfo.priorityKey] ?? 5;
  const convoy = {
    convoyId: `CNV-${String(coordinator.convoys.length + 1).padStart(3, '0')}`,
    label: convoyInfo.label,
    priorityKey: convoyInfo.priorityKey,
    priority,
    etaMinutes: convoyInfo.etaMinutes,
    gateId: convoyInfo.gateId ?? 'Players-Tunnel-Gate',
    arrived: false,
    arrivedAt: null
  };

  coordinator.convoys.push(convoy);
  coordinator.convoys.sort((a, b) => a.priority - b.priority);
  return convoy;
}

/**
 * Mark a scheduled convoy as arrived at the stadium gate.
 * @param {object} coordinator
 * @param {string} convoyId
 * @returns {{ success: boolean, convoy?: object }}
 */
export function markConvoyArrived(coordinator, convoyId) {
  const convoy = coordinator.convoys.find((c) => c.convoyId === convoyId);
  if (!convoy) {
    return { success: false };
  }
  convoy.arrived = true;
  convoy.arrivedAt = new Date().toISOString();
  return { success: true, convoy };
}

// ─── Post-Match Egress Surge Estimator ────────────────────────────────────────

/**
 * Estimate post-match egress clearance time and whether extra shuttles are needed.
 * @param {object} coordinator
 * @param {number} waitingSpectators
 * @returns {object} egressPlan
 */
export function evaluateEgressClearance(coordinator, waitingSpectators) {
  const activeRoutes = Object.values(coordinator.routes).filter((r) => r.status === ROUTE_STATUS.ACTIVE);
  let hourlyCapacity = 0;

  for (const route of activeRoutes) {
    const tripsPerHourPerBus = 60 / Math.max(1, route.headwayMinutes);
    hourlyCapacity += route.fleetCount * tripsPerHourPerBus * route.vehicleCapacity;
  }

  hourlyCapacity = Math.round(hourlyCapacity);
  const estimatedMinutes = hourlyCapacity > 0
    ? Math.ceil((waitingSpectators / hourlyCapacity) * 60)
    : Infinity;

  const slaMet = estimatedMinutes <= coordinator.targetEgressMinutes;

  return {
    waitingSpectators,
    hourlyCapacity,
    estimatedMinutes,
    targetEgressMinutes: coordinator.targetEgressMinutes,
    slaMet,
    recommendation: slaMet
      ? 'Current shuttle headway meets post-match egress SLA.'
      : 'Deploy standby reserve coaches or tighten shuttle headway to 5 minutes.'
  };
}

// ─── Transport Summary Report ─────────────────────────────────────────────────

/**
 * Generate a matchday transport operations report.
 * @param {object} coordinator
 * @returns {object} report
 */
export function generateTransportReport(coordinator) {
  const routeList = Object.values(coordinator.routes);
  const zeroEmissionTrips = coordinator.dispatches.filter(
    (d) => coordinator.routes[d.routeId]?.zeroEmission
  ).length;

  const zeroEmissionSharePct = coordinator.dispatches.length > 0
    ? parseFloat(((zeroEmissionTrips / coordinator.dispatches.length) * 100).toFixed(1))
    : 0;

  return {
    matchId: coordinator.matchId,
    generatedAt: new Date().toISOString(),
    routesActive: routeList.filter((r) => r.status === ROUTE_STATUS.ACTIVE).length,
    totalTripsDispatched: coordinator.dispatches.length,
    totalPassengersMoved: coordinator.totalPassengersMoved,
    zeroEmissionSharePct,
    convoysArrived: coordinator.convoys.filter((c) => c.arrived).length,
    convoysTotal: coordinator.convoys.length
  };
}

// ─── Default Export ───────────────────────────────────────────────────────────

export default {
  VEHICLE_TYPES,
  ROUTE_STATUS,
  CONVOY_PRIORITY,
  createTransportCoordinator,
  registerShuttleRoute,
  dispatchShuttleTrip,
  scheduleTeamConvoy,
  markConvoyArrived,
  evaluateEgressClearance,
  generateTransportReport
};
