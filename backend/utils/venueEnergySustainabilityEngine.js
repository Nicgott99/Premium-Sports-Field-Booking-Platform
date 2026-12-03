/**
 * venueEnergySustainabilityEngine.js
 *
 * Smart microgrid, energy metering, water harvesting, and carbon audit engine
 * for premium sports venues — aligned with UEFA Sustainability & ISO 20121
 * event sustainability standards.
 *
 * @module venueEnergySustainabilityEngine
 */

// ─── Energy & Water Definitions ──────────────────────────────────────────────

export const ENERGY_SOURCES = {
  SOLAR_ROOF:     { id: 'SOLAR_ROOF',     label: 'Rooftop Solar PV',   kgCO2PerKwh: 0.02, costPerKwh: 0.04, renewable: true,  priority: 1 },
  BATTERY_BESS:   { id: 'BATTERY_BESS',   label: 'Battery Storage',    kgCO2PerKwh: 0.03, costPerKwh: 0.06, renewable: true,  priority: 2 },
  GRID_RENEWABLE: { id: 'GRID_RENEWABLE', label: 'Green Grid PPA',     kgCO2PerKwh: 0.08, costPerKwh: 0.19, renewable: true,  priority: 3 },
  GRID_STANDARD:  { id: 'GRID_STANDARD',  label: 'Standard Grid',      kgCO2PerKwh: 0.38, costPerKwh: 0.24, renewable: false, priority: 4 },
  DIESEL_BACKUP:  { id: 'DIESEL_BACKUP',  label: 'Diesel Generator',   kgCO2PerKwh: 0.85, costPerKwh: 0.48, renewable: false, priority: 5 }
};

export const VENUE_LOAD_ZONES = {
  FLOODLIGHTS:        { id: 'FLOODLIGHTS',        label: 'Stadium Floodlights', critical: true,  sheddablePct: 0  },
  BROADCAST_COMPOUND: { id: 'BROADCAST_COMPOUND', label: 'Broadcast Compound',  critical: true,  sheddablePct: 0  },
  SCOREBOARD_LED:     { id: 'SCOREBOARD_LED',     label: 'LED Scoreboards',     critical: false, sheddablePct: 25 },
  UNDERSOIL_HEATING:  { id: 'UNDERSOIL_HEATING',  label: 'Undersoil Heating',   critical: false, sheddablePct: 40 },
  IRRIGATION_PUMPS:   { id: 'IRRIGATION_PUMPS',   label: 'Irrigation Pumps',    critical: false, sheddablePct: 50 },
  HVAC_CONCOURSE:     { id: 'HVAC_CONCOURSE',     label: 'Concourse HVAC',      critical: false, sheddablePct: 35 },
  EV_CHARGERS:        { id: 'EV_CHARGERS',        label: 'Car Park EV Chargers',critical: false, sheddablePct: 80 }
};

export const WATER_SOURCES = {
  RAINWATER_CISTERN:  { id: 'RAINWATER_CISTERN',  label: 'Rainwater Harvesting', costPerLitre: 0.0004, potableOffset: true  },
  GREYWATER_RECYCLED: { id: 'GREYWATER_RECYCLED', label: 'Recycled Greywater',   costPerLitre: 0.0008, potableOffset: true  },
  MAINS_MUNICIPAL:    { id: 'MAINS_MUNICIPAL',    label: 'Municipal Mains',      costPerLitre: 0.0025, potableOffset: false }
};

export const SUSTAINABILITY_TIERS = [
  { tier: 'PLATINUM',          maxKgCO2PerAttendee: 0.12 },
  { tier: 'GOLD',              maxKgCO2PerAttendee: 0.25 },
  { tier: 'SILVER',            maxKgCO2PerAttendee: 0.45 },
  { tier: 'STANDARD',          maxKgCO2PerAttendee: 0.75 },
  { tier: 'NEEDS_IMPROVEMENT', maxKgCO2PerAttendee: Infinity }
];

// ─── Profile Creation ─────────────────────────────────────────────────────────

/**
 * Create a venue energy and sustainability tracking profile.
 * @param {string} venueId
 * @param {object} [config]
 * @returns {object} profile
 */
export function createVenueEnergyProfile(venueId, config = {}) {
  const batteryCapacityKwh = config.batteryCapacityKwh ?? 1200;
  const initialBatteryKwh  = Math.min(batteryCapacityKwh, config.initialBatteryKwh ?? 600);
  const cisternCapacityL   = config.cisternCapacityL   ?? 80000;
  const initialCisternL    = Math.min(cisternCapacityL, config.initialCisternL ?? 45000);

  return {
    venueId,
    createdAt: new Date().toISOString(),
    solarCapacityKw: config.solarCapacityKw ?? 450,
    solarBufferKwh: config.initialSolarBufferKwh ?? 0,
    battery: {
      capacityKwh: batteryCapacityKwh,
      storedKwh: initialBatteryKwh,
      minReservePct: config.minReservePct ?? 15
    },
    water: {
      cisternCapacityL,
      rainwaterStoredL: initialCisternL,
      greywaterStoredL: config.initialGreywaterL ?? 12000,
      usedBySource: {
        RAINWATER_CISTERN: 0,
        GREYWATER_RECYCLED: 0,
        MAINS_MUNICIPAL: 0
      },
      totalWaterCost: 0
    },
    gridRenewableQuotaKwh: config.gridRenewableQuotaKwh ?? 5000,
    energyBySource: {
      SOLAR_ROOF: 0,
      BATTERY_BESS: 0,
      GRID_RENEWABLE: 0,
      GRID_STANDARD: 0,
      DIESEL_BACKUP: 0
    },
    zoneConsumptionKwh: {},
    totalCost: 0,
    totalCO2Kg: 0,
    events: []
  };
}

// ─── Generation & Battery Charging ────────────────────────────────────────────

/**
 * Record on-site clean generation (e.g., solar PV) and charge battery with surplus.
 * @param {object} profile
 * @param {number} kwhGenerated
 * @param {number} [directToBufferKwh]
 * @returns {{ generatedKwh: number, bufferedKwh: number, chargedBatteryKwh: number, batterySocPct: number }}
 */
export function recordSolarGeneration(profile, kwhGenerated, directToBufferKwh = null) {
  if (kwhGenerated < 0) {
    throw new Error('Generated kWh cannot be negative');
  }

  const bufferShare = directToBufferKwh === null
    ? parseFloat((kwhGenerated * 0.6).toFixed(2))
    : Math.min(kwhGenerated, directToBufferKwh);

  profile.solarBufferKwh = parseFloat((profile.solarBufferKwh + bufferShare).toFixed(2));

  const batteryHeadroom = Math.max(0, profile.battery.capacityKwh - profile.battery.storedKwh);
  const surplusForBattery = Math.max(0, kwhGenerated - bufferShare);
  const chargedBatteryKwh = parseFloat(Math.min(batteryHeadroom, surplusForBattery).toFixed(2));

  profile.battery.storedKwh = parseFloat((profile.battery.storedKwh + chargedBatteryKwh).toFixed(2));
  const batterySocPct = parseFloat(((profile.battery.storedKwh / profile.battery.capacityKwh) * 100).toFixed(1));

  profile.events.push({
    type: 'GENERATION',
    source: 'SOLAR_ROOF',
    kwhGenerated,
    bufferedKwh: bufferShare,
    chargedBatteryKwh,
    timestamp: new Date().toISOString()
  });

  return {
    generatedKwh: kwhGenerated,
    bufferedKwh: bufferShare,
    chargedBatteryKwh,
    batterySocPct
  };
}

// ─── Internal Merit-Order Dispatch ────────────────────────────────────────────

function _dispatchFromSolarAndBattery(profile, remainingKwh, dispatch) {
  let left = remainingKwh;

  if (left > 0 && profile.solarBufferKwh > 0) {
    const used = Math.min(left, profile.solarBufferKwh);
    profile.solarBufferKwh = parseFloat((profile.solarBufferKwh - used).toFixed(3));
    dispatch.SOLAR_ROOF = (dispatch.SOLAR_ROOF || 0) + used;
    left = parseFloat((left - used).toFixed(3));
  }

  const minReserveKwh = profile.battery.capacityKwh * (profile.battery.minReservePct / 100);
  const availableBattery = Math.max(0, profile.battery.storedKwh - minReserveKwh);

  if (left > 0 && availableBattery > 0) {
    const used = Math.min(left, availableBattery);
    profile.battery.storedKwh = parseFloat((profile.battery.storedKwh - used).toFixed(3));
    dispatch.BATTERY_BESS = (dispatch.BATTERY_BESS || 0) + used;
    left = parseFloat((left - used).toFixed(3));
  }

  return left;
}

function _dispatchFromGridAndBackup(profile, remainingKwh, allowDiesel, dispatch) {
  let left = remainingKwh;

  if (left > 0 && profile.gridRenewableQuotaKwh > 0) {
    const used = Math.min(left, profile.gridRenewableQuotaKwh);
    profile.gridRenewableQuotaKwh = parseFloat((profile.gridRenewableQuotaKwh - used).toFixed(3));
    dispatch.GRID_RENEWABLE = (dispatch.GRID_RENEWABLE || 0) + used;
    left = parseFloat((left - used).toFixed(3));
  }

  if (left > 0 && !allowDiesel) {
    dispatch.GRID_STANDARD = (dispatch.GRID_STANDARD || 0) + left;
    left = 0;
  } else if (left > 0) {
    const gridShare = parseFloat((left * 0.8).toFixed(3));
    const dieselShare = parseFloat((left - gridShare).toFixed(3));
    dispatch.GRID_STANDARD = (dispatch.GRID_STANDARD || 0) + gridShare;
    dispatch.DIESEL_BACKUP = (dispatch.DIESEL_BACKUP || 0) + dieselShare;
    left = 0;
  }

  return left;
}

// ─── Zone Metering ────────────────────────────────────────────────────────────

/**
 * Meter energy consumption for a venue load zone using merit-order clean dispatch.
 * @param {object} profile
 * @param {string} zoneId
 * @param {number} kwhConsumed
 * @param {object} [options]
 * @param {boolean} [options.allowDieselFallback=false]
 * @returns {object} meteringResult
 */
export function meterZoneConsumption(profile, zoneId, kwhConsumed, options = {}) {
  const zone = VENUE_LOAD_ZONES[zoneId];
  if (!zone) {
    throw new Error(`Unknown venue load zone: ${zoneId}`);
  }
  if (kwhConsumed <= 0) {
    throw new Error('Consumed kWh must be positive');
  }

  const dispatch = {};
  const left = _dispatchFromSolarAndBattery(profile, kwhConsumed, dispatch);
  _dispatchFromGridAndBackup(profile, left, Boolean(options.allowDieselFallback), dispatch);

  let eventCost = 0;
  let eventCO2  = 0;

  for (const [sourceId, kwh] of Object.entries(dispatch)) {
    const rounded = parseFloat(kwh.toFixed(3));
    const src = ENERGY_SOURCES[sourceId];
    profile.energyBySource[sourceId] = parseFloat((profile.energyBySource[sourceId] + rounded).toFixed(3));
    eventCost += rounded * src.costPerKwh;
    eventCO2  += rounded * src.kgCO2PerKwh;
  }

  eventCost = parseFloat(eventCost.toFixed(2));
  eventCO2  = parseFloat(eventCO2.toFixed(2));

  profile.zoneConsumptionKwh[zoneId] = parseFloat(((profile.zoneConsumptionKwh[zoneId] || 0) + kwhConsumed).toFixed(3));
  profile.totalCost  = parseFloat((profile.totalCost + eventCost).toFixed(2));
  profile.totalCO2Kg = parseFloat((profile.totalCO2Kg + eventCO2).toFixed(2));

  const record = {
    type: 'CONSUMPTION',
    zoneId,
    zoneLabel: zone.label,
    kwhConsumed,
    dispatch,
    costGBP: eventCost,
    co2Kg: eventCO2,
    timestamp: new Date().toISOString()
  };
  profile.events.push(record);

  return record;
}

// ─── Water Harvesting & Irrigation Offset ─────────────────────────────────────

/**
 * Allocate water for turf irrigation or concourse use, prioritizing harvested rainwater.
 * @param {object} profile
 * @param {number} litresNeeded
 * @param {boolean} [preferHarvested=true]
 * @returns {object} waterRecord
 */
export function logWaterUsage(profile, litresNeeded, preferHarvested = true) {
  if (litresNeeded <= 0) {
    throw new Error('Litres needed must be positive');
  }

  let remaining = litresNeeded;
  const allocation = { RAINWATER_CISTERN: 0, GREYWATER_RECYCLED: 0, MAINS_MUNICIPAL: 0 };

  if (preferHarvested && profile.water.rainwaterStoredL > 0) {
    const used = Math.min(remaining, profile.water.rainwaterStoredL);
    profile.water.rainwaterStoredL -= used;
    allocation.RAINWATER_CISTERN = used;
    remaining -= used;
  }

  if (preferHarvested && remaining > 0 && profile.water.greywaterStoredL > 0) {
    const used = Math.min(remaining, profile.water.greywaterStoredL);
    profile.water.greywaterStoredL -= used;
    allocation.GREYWATER_RECYCLED = used;
    remaining -= used;
  }

  if (remaining > 0) {
    allocation.MAINS_MUNICIPAL = remaining;
  }

  let cost = 0;
  for (const [srcId, litres] of Object.entries(allocation)) {
    profile.water.usedBySource[srcId] += litres;
    cost += litres * WATER_SOURCES[srcId].costPerLitre;
  }

  cost = parseFloat(cost.toFixed(2));
  profile.water.totalWaterCost = parseFloat((profile.water.totalWaterCost + cost).toFixed(2));

  const harvestedUsed = allocation.RAINWATER_CISTERN + allocation.GREYWATER_RECYCLED;
  const potableOffsetPct = parseFloat(((harvestedUsed / litresNeeded) * 100).toFixed(1));

  return {
    litresNeeded,
    allocation,
    potableOffsetPct,
    costGBP: cost
  };
}

// ─── Peak Demand Load-Shedding Advisor ────────────────────────────────────────

/**
 * Recommend non-critical zone load shedding if projected matchday demand exceeds clean capacity.
 * @param {object} profile
 * @param {Record<string, number>} projectedZoneKw - current demand per zone in kW
 * @param {number} cleanCeilingKw - max available clean kW threshold
 * @returns {object} plan
 */
export function optimizeMatchdayLoadShedding(profile, projectedZoneKw, cleanCeilingKw) {
  const totalProjectedKw = Object.values(projectedZoneKw).reduce((sum, kw) => sum + kw, 0);
  const deficitKw = parseFloat(Math.max(0, totalProjectedKw - cleanCeilingKw).toFixed(2));

  if (deficitKw === 0) {
    return {
      sheddingRequired: false,
      totalProjectedKw,
      cleanCeilingKw,
      deficitKw: 0,
      sheddableSavingsKw: 0,
      actions: []
    };
  }

  let remainingToShed = deficitKw;
  const actions = [];
  let totalSaved = 0;

  const candidates = Object.entries(projectedZoneKw)
    .filter(([zoneId]) => VENUE_LOAD_ZONES[zoneId] && !VENUE_LOAD_ZONES[zoneId].critical)
    .sort((a, b) => VENUE_LOAD_ZONES[b[0]].sheddablePct - VENUE_LOAD_ZONES[a[0]].sheddablePct);

  for (const [zoneId, currentKw] of candidates) {
    if (remainingToShed <= 0) {
      break;
    }
    const zone = VENUE_LOAD_ZONES[zoneId];
    const maxShedKw = parseFloat(((currentKw * zone.sheddablePct) / 100).toFixed(2));
    if (maxShedKw <= 0) {
      continue;
    }
    const shedKw = parseFloat(Math.min(remainingToShed, maxShedKw).toFixed(2));
    actions.push({
      zoneId,
      label: zone.label,
      shedKw,
      reductionPct: parseFloat(((shedKw / currentKw) * 100).toFixed(1))
    });
    remainingToShed = parseFloat((remainingToShed - shedKw).toFixed(2));
    totalSaved = parseFloat((totalSaved + shedKw).toFixed(2));
  }

  return {
    sheddingRequired: true,
    totalProjectedKw,
    cleanCeilingKw,
    deficitKw,
    sheddableSavingsKw: totalSaved,
    residualDeficitKw: Math.max(0, parseFloat((deficitKw - totalSaved).toFixed(2))),
    actions
  };
}

// ─── Sustainability Audit Report ──────────────────────────────────────────────

/**
 * Determine UEFA/ISO 20121 sustainability rating based on CO2 per attendee.
 * @param {number} kgCO2PerAttendee
 * @returns {string}
 */
export function classifySustainabilityTier(kgCO2PerAttendee) {
  const match = SUSTAINABILITY_TIERS.find((item) => kgCO2PerAttendee <= item.maxKgCO2PerAttendee);
  return match ? match.tier : 'NEEDS_IMPROVEMENT';
}

/**
 * Generate a complete ISO 20121 / UEFA sustainability audit for a matchday.
 * @param {object} profile
 * @param {number} attendanceCount
 * @returns {object} auditReport
 */
export function generateSustainabilityAudit(profile, attendanceCount = 1) {
  const safeAttendance = Math.max(1, attendanceCount);
  const totalKwh = Object.values(profile.energyBySource).reduce((sum, val) => sum + val, 0);

  let renewableKwh = 0;
  for (const [srcId, kwh] of Object.entries(profile.energyBySource)) {
    if (ENERGY_SOURCES[srcId]?.renewable) {
      renewableKwh += kwh;
    }
  }

  const renewableSharePct = totalKwh > 0
    ? parseFloat(((renewableKwh / totalKwh) * 100).toFixed(1))
    : 100.0;

  const totalWaterL = Object.values(profile.water.usedBySource).reduce((sum, val) => sum + val, 0);
  const harvestedWaterL = profile.water.usedBySource.RAINWATER_CISTERN + profile.water.usedBySource.GREYWATER_RECYCLED;
  const potableOffsetPct = totalWaterL > 0
    ? parseFloat(((harvestedWaterL / totalWaterL) * 100).toFixed(1))
    : 100.0;

  const kgCO2PerAttendee = parseFloat((profile.totalCO2Kg / safeAttendance).toFixed(3));
  const rating = classifySustainabilityTier(kgCO2PerAttendee);

  return {
    venueId: profile.venueId,
    generatedAt: new Date().toISOString(),
    attendanceCount: safeAttendance,
    rating,
    energy: {
      totalKwh: parseFloat(totalKwh.toFixed(2)),
      renewableKwh: parseFloat(renewableKwh.toFixed(2)),
      renewableSharePct,
      bySource: { ...profile.energyBySource },
      byZone: { ...profile.zoneConsumptionKwh },
      batterySocPct: parseFloat(((profile.battery.storedKwh / profile.battery.capacityKwh) * 100).toFixed(1))
    },
    emissions: {
      totalCO2Kg: profile.totalCO2Kg,
      kgCO2PerAttendee
    },
    water: {
      totalLitresUsed: totalWaterL,
      harvestedLitresUsed: harvestedWaterL,
      potableOffsetPct,
      rainwaterRemainingL: profile.water.rainwaterStoredL
    },
    financials: {
      energyCostGBP: profile.totalCost,
      waterCostGBP: profile.water.totalWaterCost,
      totalUtilityGBP: parseFloat((profile.totalCost + profile.water.totalWaterCost).toFixed(2))
    }
  };
}

// ─── Default Export ───────────────────────────────────────────────────────────

export default {
  ENERGY_SOURCES,
  VENUE_LOAD_ZONES,
  WATER_SOURCES,
  SUSTAINABILITY_TIERS,
  createVenueEnergyProfile,
  recordSolarGeneration,
  meterZoneConsumption,
  logWaterUsage,
  optimizeMatchdayLoadShedding,
  classifySustainabilityTier,
  generateSustainabilityAudit
};
