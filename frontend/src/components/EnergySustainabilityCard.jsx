import { useState, useMemo } from 'react';
import {
  Sun,
  BatteryCharging,
  Zap,
  Droplets,
  Leaf,
  AlertTriangle,
  CheckCircle2,
  BarChart3,
  Sliders,
  ShieldCheck,
} from 'lucide-react';
import PropTypes from 'prop-types';

// ---------------------------------------------------------------------------
// Constants mirroring venueEnergySustainabilityEngine
// ---------------------------------------------------------------------------

const ENERGY_SOURCES = {
  SOLAR_ROOF:     { id: 'SOLAR_ROOF',     label: 'Rooftop Solar PV', kgCO2PerKwh: 0.02, costPerKwh: 0.04, renewable: true },
  BATTERY_BESS:   { id: 'BATTERY_BESS',   label: 'Battery Storage',  kgCO2PerKwh: 0.03, costPerKwh: 0.06, renewable: true },
  GRID_RENEWABLE: { id: 'GRID_RENEWABLE', label: 'Green Grid PPA',   kgCO2PerKwh: 0.08, costPerKwh: 0.19, renewable: true },
  GRID_STANDARD:  { id: 'GRID_STANDARD',  label: 'Standard Grid',    kgCO2PerKwh: 0.38, costPerKwh: 0.24, renewable: false },
  DIESEL_BACKUP:  { id: 'DIESEL_BACKUP',  label: 'Diesel Generator', kgCO2PerKwh: 0.85, costPerKwh: 0.48, renewable: false },
};

const VENUE_LOAD_ZONES = {
  FLOODLIGHTS:        { id: 'FLOODLIGHTS',        label: 'Stadium Floodlights',  critical: true,  sheddablePct: 0,  defaultKw: 180 },
  BROADCAST_COMPOUND: { id: 'BROADCAST_COMPOUND', label: 'Broadcast Compound',   critical: true,  sheddablePct: 0,  defaultKw: 95 },
  SCOREBOARD_LED:     { id: 'SCOREBOARD_LED',     label: 'LED Scoreboards',      critical: false, sheddablePct: 25, defaultKw: 40 },
  UNDERSOIL_HEATING:  { id: 'UNDERSOIL_HEATING',  label: 'Undersoil Heating',    critical: false, sheddablePct: 40, defaultKw: 110 },
  IRRIGATION_PUMPS:   { id: 'IRRIGATION_PUMPS',   label: 'Irrigation Pumps',     critical: false, sheddablePct: 50, defaultKw: 35 },
  HVAC_CONCOURSE:     { id: 'HVAC_CONCOURSE',     label: 'Concourse HVAC',       critical: false, sheddablePct: 35, defaultKw: 130 },
  EV_CHARGERS:        { id: 'EV_CHARGERS',        label: 'Car Park EV Chargers', critical: false, sheddablePct: 80, defaultKw: 90 },
};

const WATER_COSTS = {
  RAINWATER_CISTERN:  0.0004,
  GREYWATER_RECYCLED: 0.0008,
  MAINS_MUNICIPAL:    0.0025,
};

// ---------------------------------------------------------------------------
// Pure Helpers
// ---------------------------------------------------------------------------

function classifyRating(kgCO2PerAttendee) {
  if (kgCO2PerAttendee <= 0.12) return 'PLATINUM';
  if (kgCO2PerAttendee <= 0.25) return 'GOLD';
  if (kgCO2PerAttendee <= 0.45) return 'SILVER';
  if (kgCO2PerAttendee <= 0.75) return 'STANDARD';
  return 'NEEDS_IMPROVEMENT';
}

function getRatingBadgeClasses(rating) {
  const map = {
    PLATINUM:          'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    GOLD:              'bg-amber-500/15 text-amber-300 border-amber-500/30',
    SILVER:            'bg-slate-400/15 text-slate-200 border-slate-400/30',
    STANDARD:          'bg-blue-500/15 text-blue-300 border-blue-500/30',
    NEEDS_IMPROVEMENT: 'bg-red-500/15 text-red-300 border-red-500/30',
  };
  return map[rating] ?? map.STANDARD;
}

function dispatchMeritOrder(state, kwhConsumed, allowDiesel) {
  let left = kwhConsumed;
  const dispatch = {};

  let solarBufferKwh = state.solarBufferKwh;
  let batteryStoredKwh = state.battery.storedKwh;
  let gridRenewableQuotaKwh = state.gridRenewableQuotaKwh;

  if (left > 0 && solarBufferKwh > 0) {
    const used = Math.min(left, solarBufferKwh);
    solarBufferKwh = parseFloat((solarBufferKwh - used).toFixed(2));
    dispatch.SOLAR_ROOF = used;
    left = parseFloat((left - used).toFixed(2));
  }

  const minReserve = state.battery.capacityKwh * (state.battery.minReservePct / 100);
  const availBattery = Math.max(0, batteryStoredKwh - minReserve);
  if (left > 0 && availBattery > 0) {
    const used = Math.min(left, availBattery);
    batteryStoredKwh = parseFloat((batteryStoredKwh - used).toFixed(2));
    dispatch.BATTERY_BESS = used;
    left = parseFloat((left - used).toFixed(2));
  }

  if (left > 0 && gridRenewableQuotaKwh > 0) {
    const used = Math.min(left, gridRenewableQuotaKwh);
    gridRenewableQuotaKwh = parseFloat((gridRenewableQuotaKwh - used).toFixed(2));
    dispatch.GRID_RENEWABLE = used;
    left = parseFloat((left - used).toFixed(2));
  }

  if (left > 0 && !allowDiesel) {
    dispatch.GRID_STANDARD = left;
  } else if (left > 0) {
    const gridShare = parseFloat((left * 0.8).toFixed(2));
    const dieselShare = parseFloat((left - gridShare).toFixed(2));
    dispatch.GRID_STANDARD = gridShare;
    dispatch.DIESEL_BACKUP = dieselShare;
  }

  let eventCost = 0;
  let eventCO2 = 0;
  Object.entries(dispatch).forEach(([srcId, kwh]) => {
    eventCost += kwh * ENERGY_SOURCES[srcId].costPerKwh;
    eventCO2 += kwh * ENERGY_SOURCES[srcId].kgCO2PerKwh;
  });

  return {
    dispatch,
    solarBufferKwh,
    batteryStoredKwh,
    gridRenewableQuotaKwh,
    eventCost: parseFloat(eventCost.toFixed(2)),
    eventCO2: parseFloat(eventCO2.toFixed(2)),
  };
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function EnergySustainabilityCard({
  venueId,
  venueName,
  attendanceCount,
  initialBatteryKwh,
  initialRainwaterL,
}) {
  const [state, setState] = useState(() => ({
    solarBufferKwh: 180,
    battery: { capacityKwh: 1200, storedKwh: initialBatteryKwh, minReservePct: 15 },
    gridRenewableQuotaKwh: 4500,
    energyBySource: {
      SOLAR_ROOF: 310,
      BATTERY_BESS: 140,
      GRID_RENEWABLE: 220,
      GRID_STANDARD: 45,
      DIESEL_BACKUP: 0,
    },
    zoneConsumptionKwh: {
      FLOODLIGHTS: 360,
      HVAC_CONCOURSE: 210,
      SCOREBOARD_LED: 85,
      EV_CHARGERS: 60,
    },
    totalCost: 78.8,
    totalCO2Kg: 45.1,
    water: {
      cisternCapacityL: 80000,
      rainwaterStoredL: initialRainwaterL,
      greywaterStoredL: 12000,
      usedBySource: { RAINWATER_CISTERN: 18000, GREYWATER_RECYCLED: 4000, MAINS_MUNICIPAL: 0 },
      totalWaterCost: 10.4,
    },
  }));

  const [activeTab, setActiveTab] = useState('microgrid');
  const [solarInput, setSolarInput] = useState(120);
  const [selectedZone, setSelectedZone] = useState('FLOODLIGHTS');
  const [zoneKwhInput, setZoneKwhInput] = useState(90);
  const [allowDiesel, setAllowDiesel] = useState(false);
  const [waterLitresInput, setWaterLitresInput] = useState(5000);
  const [preferHarvested, setPreferHarvested] = useState(true);
  const [cleanCeilingKw, setCleanCeilingKw] = useState(520);
  const [notice, setNotice] = useState(null);

  const metrics = useMemo(() => {
    const totalKwh = Object.values(state.energyBySource).reduce((a, b) => a + b, 0);
    const renewableKwh = Object.entries(state.energyBySource).reduce((sum, [id, val]) => {
      return ENERGY_SOURCES[id]?.renewable ? sum + val : sum;
    }, 0);
    const renewableSharePct = totalKwh > 0 ? parseFloat(((renewableKwh / totalKwh) * 100).toFixed(1)) : 100;
    const batterySocPct = parseFloat(((state.battery.storedKwh / state.battery.capacityKwh) * 100).toFixed(1));
    const kgCO2PerAttendee = parseFloat((state.totalCO2Kg / Math.max(1, attendanceCount)).toFixed(3));
    const rating = classifyRating(kgCO2PerAttendee);

    const totalWaterL = Object.values(state.water.usedBySource).reduce((a, b) => a + b, 0);
    const harvestedL = state.water.usedBySource.RAINWATER_CISTERN + state.water.usedBySource.GREYWATER_RECYCLED;
    const potableOffsetPct = totalWaterL > 0 ? parseFloat(((harvestedL / totalWaterL) * 100).toFixed(1)) : 100;

    return {
      totalKwh: parseFloat(totalKwh.toFixed(1)),
      renewableSharePct,
      batterySocPct,
      kgCO2PerAttendee,
      rating,
      potableOffsetPct,
    };
  }, [state, attendanceCount]);

  const sheddingPlan = useMemo(() => {
    const totalProjectedKw = Object.values(VENUE_LOAD_ZONES).reduce((s, z) => s + z.defaultKw, 0);
    const deficitKw = Math.max(0, totalProjectedKw - cleanCeilingKw);
    if (deficitKw === 0) {
      return { required: false, totalProjectedKw, deficitKw: 0, savingsKw: 0, actions: [] };
    }

    let leftToShed = deficitKw;
    const actions = [];
    let savingsKw = 0;

    Object.values(VENUE_LOAD_ZONES)
      .filter((z) => !z.critical)
      .sort((a, b) => b.sheddablePct - a.sheddablePct)
      .forEach((zone) => {
        if (leftToShed <= 0) return;
        const maxShed = parseFloat(((zone.defaultKw * zone.sheddablePct) / 100).toFixed(1));
        const shed = parseFloat(Math.min(leftToShed, maxShed).toFixed(1));
        if (shed > 0) {
          actions.push({ zoneId: zone.id, label: zone.label, shedKw: shed });
          leftToShed = parseFloat((leftToShed - shed).toFixed(1));
          savingsKw = parseFloat((savingsKw + shed).toFixed(1));
        }
      });

    return { required: true, totalProjectedKw, deficitKw, savingsKw, actions };
  }, [cleanCeilingKw]);

  const handleRecordSolar = (e) => {
    e.preventDefault();
    if (solarInput <= 0) return;
    const bufferShare = parseFloat((solarInput * 0.6).toFixed(2));
    const headroom = Math.max(0, state.battery.capacityKwh - state.battery.storedKwh);
    const charged = parseFloat(Math.min(headroom, solarInput - bufferShare).toFixed(2));

    setState((prev) => ({
      ...prev,
      solarBufferKwh: parseFloat((prev.solarBufferKwh + bufferShare).toFixed(2)),
      battery: {
        ...prev.battery,
        storedKwh: parseFloat((prev.battery.storedKwh + charged).toFixed(2)),
      },
    }));

    setNotice(`Recorded ${solarInput} kWh solar PV: +${bufferShare} kWh buffer, +${charged} kWh to BESS.`);
  };

  const handleMeterZone = (e) => {
    e.preventDefault();
    if (zoneKwhInput <= 0) return;
    const res = dispatchMeritOrder(state, zoneKwhInput, allowDiesel);

    setState((prev) => {
      const nextBySource = { ...prev.energyBySource };
      Object.entries(res.dispatch).forEach(([srcId, kwh]) => {
        nextBySource[srcId] = parseFloat(((nextBySource[srcId] || 0) + kwh).toFixed(2));
      });
      return {
        ...prev,
        solarBufferKwh: res.solarBufferKwh,
        gridRenewableQuotaKwh: res.gridRenewableQuotaKwh,
        battery: { ...prev.battery, storedKwh: res.batteryStoredKwh },
        energyBySource: nextBySource,
        zoneConsumptionKwh: {
          ...prev.zoneConsumptionKwh,
          [selectedZone]: parseFloat(((prev.zoneConsumptionKwh[selectedZone] || 0) + zoneKwhInput).toFixed(2)),
        },
        totalCost: parseFloat((prev.totalCost + res.eventCost).toFixed(2)),
        totalCO2Kg: parseFloat((prev.totalCO2Kg + res.eventCO2).toFixed(2)),
      };
    });

    setNotice(`Metered ${zoneKwhInput} kWh for ${VENUE_LOAD_ZONES[selectedZone].label} (£${res.eventCost}, ${res.eventCO2} kgCO2).`);
  };

  const handleLogWater = (e) => {
    e.preventDefault();
    if (waterLitresInput <= 0) return;

    let rem = waterLitresInput;
    let rainUsed = 0;
    let greyUsed = 0;
    let mainsUsed = 0;

    if (preferHarvested && state.water.rainwaterStoredL > 0) {
      rainUsed = Math.min(rem, state.water.rainwaterStoredL);
      rem -= rainUsed;
    }
    if (preferHarvested && rem > 0 && state.water.greywaterStoredL > 0) {
      greyUsed = Math.min(rem, state.water.greywaterStoredL);
      rem -= greyUsed;
    }
    if (rem > 0) mainsUsed = rem;

    const cost = parseFloat((
      rainUsed * WATER_COSTS.RAINWATER_CISTERN
      + greyUsed * WATER_COSTS.GREYWATER_RECYCLED
      + mainsUsed * WATER_COSTS.MAINS_MUNICIPAL
    ).toFixed(2));

    setState((prev) => ({
      ...prev,
      water: {
        ...prev.water,
        rainwaterStoredL: prev.water.rainwaterStoredL - rainUsed,
        greywaterStoredL: prev.water.greywaterStoredL - greyUsed,
        usedBySource: {
          RAINWATER_CISTERN: prev.water.usedBySource.RAINWATER_CISTERN + rainUsed,
          GREYWATER_RECYCLED: prev.water.usedBySource.GREYWATER_RECYCLED + greyUsed,
          MAINS_MUNICIPAL: prev.water.usedBySource.MAINS_MUNICIPAL + mainsUsed,
        },
        totalWaterCost: parseFloat((prev.water.totalWaterCost + cost).toFixed(2)),
      },
    }));

    setNotice(`Allocated ${waterLitresInput.toLocaleString()} L water (Rainwater: ${rainUsed.toLocaleString()} L, Mains: ${mainsUsed.toLocaleString()} L).`);
  };

  const tabs = [
    { id: 'microgrid', label: 'Microgrid & Zones', icon: Zap },
    { id: 'water',     label: 'Water & Load Shedding', icon: Droplets },
    { id: 'audit',     label: 'ESG Audit', icon: BarChart3 },
  ];

  return (
    <div className="bg-slate-950/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950/30">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-300">
            <Leaf className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold tracking-tight text-white">Energy &amp; Sustainability</h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> ISO 20121
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {venueName} · <span className="font-mono text-slate-300">{venueId}</span>
            </p>
          </div>
        </div>

        <span className={`px-3 py-1 rounded-xl text-xs font-bold border ${getRatingBadgeClasses(metrics.rating)}`}>
          {metrics.rating}
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/40">
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Sun className="w-3.5 h-3.5 text-amber-400" /> Renewable Share
          </div>
          <div className="text-lg font-bold text-emerald-300 mt-0.5">{metrics.renewableSharePct}%</div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <BatteryCharging className="w-3.5 h-3.5 text-cyan-400" /> BESS SoC
          </div>
          <div className="text-lg font-bold text-cyan-300 mt-0.5">
            {metrics.batterySocPct}% <span className="text-xs font-normal text-slate-500">({state.battery.storedKwh} kWh)</span>
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Leaf className="w-3.5 h-3.5 text-emerald-400" /> Carbon Footprint
          </div>
          <div className="text-lg font-bold text-white mt-0.5">
            {state.totalCO2Kg} <span className="text-xs font-normal text-slate-400">kgCO₂</span>
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Droplets className="w-3.5 h-3.5 text-sky-400" /> Potable Offset
          </div>
          <div className="text-lg font-bold text-sky-300 mt-0.5">{metrics.potableOffsetPct}%</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 px-5 pt-3 pb-2 border-b border-slate-800/80">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                active
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div className="px-5 pt-3">
          <div className="flex items-center justify-between rounded-xl border border-emerald-700/40 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-300">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="p-5">
        {activeTab === 'microgrid' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-4">
              <form onSubmit={handleRecordSolar} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5" /> Record Solar PV Generation
                </h4>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={solarInput}
                    onChange={(e) => setSolarInput(Number(e.target.value) || 0)}
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white transition-colors"
                  >
                    Log kWh
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">
                  Solar Buffer: <strong className="text-slate-200">{state.solarBufferKwh} kWh</strong> · Surplus auto-charges BESS.
                </p>
              </form>

              <form onSubmit={handleMeterZone} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5" /> Meter Zone Consumption
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={selectedZone}
                    onChange={(e) => setSelectedZone(e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                  >
                    {Object.values(VENUE_LOAD_ZONES).map((z) => (
                      <option key={z.id} value={z.id}>{z.label}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={zoneKwhInput}
                    onChange={(e) => setZoneKwhInput(Number(e.target.value) || 0)}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={allowDiesel}
                    onChange={(e) => setAllowDiesel(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950 text-emerald-500"
                  />
                  Allow diesel generator backup if clean quota exhausted
                </label>
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                >
                  Dispatch Merit-Order Power
                </button>
              </form>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Zone Consumption Breakdown
              </h4>
              <div className="space-y-2.5">
                {Object.entries(state.zoneConsumptionKwh).map(([zoneId, kwh]) => {
                  const pct = metrics.totalKwh > 0 ? Math.min(100, Math.round((kwh / metrics.totalKwh) * 100)) : 0;
                  return (
                    <div key={zoneId} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-300">{VENUE_LOAD_ZONES[zoneId]?.label ?? zoneId}</span>
                        <span className="font-mono font-semibold text-slate-200">{kwh} kWh ({pct}%)</span>
                      </div>
                      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'water' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleLogWater} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5" /> Turf Irrigation &amp; Water Allocation
              </h4>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={100}
                  step={500}
                  value={waterLitresInput}
                  onChange={(e) => setWaterLitresInput(Number(e.target.value) || 0)}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-600 hover:bg-sky-500 text-white transition-colors"
                >
                  Allocate (L)
                </button>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-400">
                <input
                  type="checkbox"
                  checked={preferHarvested}
                  onChange={(e) => setPreferHarvested(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-sky-500"
                />
                Prioritize rainwater cistern &amp; recycled greywater
              </label>
              <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                <div className="rounded-lg bg-slate-950 border border-slate-800 p-2.5">
                  <div className="text-slate-400">Rainwater Cistern</div>
                  <div className="font-bold text-sky-300 mt-0.5">{state.water.rainwaterStoredL.toLocaleString()} L</div>
                </div>
                <div className="rounded-lg bg-slate-950 border border-slate-800 p-2.5">
                  <div className="text-slate-400">Greywater Tank</div>
                  <div className="font-bold text-cyan-300 mt-0.5">{state.water.greywaterStoredL.toLocaleString()} L</div>
                </div>
              </div>
            </form>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5" /> Peak Load-Shedding Advisor
                </h4>
                <span className="text-xs font-mono text-slate-300">Ceiling: {cleanCeilingKw} kW</span>
              </div>
              <input
                type="range"
                min={350}
                max={750}
                step={10}
                value={cleanCeilingKw}
                onChange={(e) => setCleanCeilingKw(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
              {sheddingPlan.required ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs text-amber-300 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Deficit {sheddingPlan.deficitKw} kW — shed {sheddingPlan.savingsKw} kW across non-critical zones:
                  </div>
                  {sheddingPlan.actions.map((act) => (
                    <div key={act.zoneId} className="flex justify-between rounded-lg bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs">
                      <span className="text-slate-300">{act.label}</span>
                      <span className="font-mono font-bold text-amber-300">-{act.shedKw} kW</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-950/30 border border-emerald-700/40 px-3 py-2.5 text-xs text-emerald-300 font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  Clean supply ({cleanCeilingKw} kW) covers projected matchday peak ({sheddingPlan.totalProjectedKw} kW).
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'audit' && (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 text-slate-400 uppercase text-[11px]">
                  <tr>
                    <th className="px-3 py-2.5">Energy Source</th>
                    <th className="px-3 py-2.5 text-right">kWh</th>
                    <th className="px-3 py-2.5 text-right">CO₂ (kg)</th>
                    <th className="px-3 py-2.5 text-right">Est. Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {Object.entries(state.energyBySource).map(([srcId, kwh]) => {
                    const src = ENERGY_SOURCES[srcId];
                    return (
                      <tr key={srcId} className="bg-slate-950/60">
                        <td className="px-3 py-2.5 font-semibold text-slate-200">{src.label}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-300">{kwh}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-300">{(kwh * src.kgCO2PerKwh).toFixed(2)}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-emerald-300">£{(kwh * src.costPerKwh).toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900/70 border border-slate-800 px-4 py-3 text-xs">
              <span className="text-slate-400">
                Intensity: <strong className="text-white">{metrics.kgCO2PerAttendee} kgCO₂/attendee</strong> ({attendanceCount.toLocaleString()} spectators)
              </span>
              <span className="text-sm font-bold text-emerald-300">
                Total Utility: £{(state.totalCost + state.water.totalWaterCost).toFixed(2)} GBP
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

EnergySustainabilityCard.propTypes = {
  venueId:           PropTypes.string,
  venueName:         PropTypes.string,
  attendanceCount:   PropTypes.number,
  initialBatteryKwh: PropTypes.number,
  initialRainwaterL: PropTypes.number,
};

EnergySustainabilityCard.defaultProps = {
  venueId:           'VENUE-STADIUM-01',
  venueName:         'National Floodlit Arena',
  attendanceCount:   8500,
  initialBatteryKwh: 720,
  initialRainwaterL: 48000,
};
