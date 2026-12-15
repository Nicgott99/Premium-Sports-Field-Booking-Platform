import { useState, useMemo } from 'react';
import {
  ShieldAlert,
  Battery,
  Wind,
  CheckCircle2,
  AlertTriangle,
  Play,
  Square,
  Radar,
  ListChecks,
} from 'lucide-react';
import PropTypes from 'prop-types';

// ---------------------------------------------------------------------------
// Constants mirroring venueDroneSecurityPatrolEngine
// ---------------------------------------------------------------------------

const PATROL_SECTORS = {
  NORTH_PERIMETER: { id: 'NORTH_PERIMETER', label: 'North Perimeter & Turnstiles', altitudeM: 35 },
  SOUTH_PLAZA:     { id: 'SOUTH_PLAZA',     label: 'South Fan Plaza',              altitudeM: 40 },
  CAR_PARK_EAST:   { id: 'CAR_PARK_EAST',   label: 'East Car Park & Coaches',      altitudeM: 45 },
  ROOF_CANOPY:     { id: 'ROOF_CANOPY',     label: 'Stadium Roof & Floodlights',   altitudeM: 65 },
};

const SAFETY_THRESHOLDS = {
  MIN_DISPATCH_BATTERY_PCT: 45,
  AUTO_RTD_BATTERY_PCT:     20,
  MAX_WIND_SPEED_KMH:       42,
};

// ---------------------------------------------------------------------------
// Pure Helpers
// ---------------------------------------------------------------------------

function getSeverityBadge(severity) {
  const map = {
    CRITICAL: 'bg-red-500/15 text-red-300 border-red-500/30',
    HIGH:     'bg-orange-500/15 text-orange-300 border-orange-500/30',
    MEDIUM:   'bg-amber-500/15 text-amber-300 border-amber-500/30',
    LOW:      'bg-blue-500/15 text-blue-300 border-blue-500/30',
  };
  return map[severity] ?? map.LOW;
}

function getDroneStatusBadge(status) {
  const map = {
    PATROLLING: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    DOCKED:     'bg-slate-500/15 text-slate-300 border-slate-500/30',
    RETURNING:  'bg-amber-500/15 text-amber-300 border-amber-500/30',
  };
  return map[status] ?? map.DOCKED;
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function DroneSecurityPatrolCard({ venueId, venueName, initialDrones }) {
  const [drones, setDrones] = useState(() => initialDrones);
  const [windSpeedKmh, setWindSpeedKmh] = useState(16);
  const [airspaceClear, setAirspaceClear] = useState(true);
  const [selectedSector, setSelectedSector] = useState('NORTH_PERIMETER');
  const [anomalies, setAnomalies] = useState([
    {
      anomalyId: 'ANM-0001',
      droneId: 'DRN-01',
      sectorId: 'NORTH_PERIMETER',
      severity: 'MEDIUM',
      description: 'Unattended bag flagged near Turnstile 4',
      resolved: false,
    },
  ]);
  const [flightLogs, setFlightLogs] = useState([
    { id: 1, type: 'LAUNCH', droneId: 'DRN-01', detail: 'North Perimeter & Turnstiles (35m AGL)' },
  ]);

  const [activeTab, setActiveTab] = useState('fleet');
  const [anomalyDrone, setAnomalyDrone] = useState('DRN-01');
  const [anomalySeverity, setAnomalySeverity] = useState('MEDIUM');
  const [anomalyDesc, setAnomalyDesc] = useState('');
  const [notice, setNotice] = useState(null);

  const flightSafe = airspaceClear && windSpeedKmh <= SAFETY_THRESHOLDS.MAX_WIND_SPEED_KMH;

  const stats = useMemo(() => {
    const activePatrols = drones.filter((d) => d.status === 'PATROLLING').length;
    const missionsCompleted = drones.reduce((s, d) => s + d.missionsCompleted, 0);
    const openAnomalies = anomalies.filter((a) => !a.resolved).length;
    return { activePatrols, missionsCompleted, openAnomalies };
  }, [drones, anomalies]);

  const handleLaunchDrone = (droneId) => {
    const drone = drones.find((d) => d.droneId === droneId);
    if (!drone) return;
    if (!flightSafe) {
      setNotice('Launch aborted: airspace TFR active or wind exceeds 42 km/h.');
      return;
    }
    if (drone.batteryPct < SAFETY_THRESHOLDS.MIN_DISPATCH_BATTERY_PCT) {
      setNotice(`${droneId} battery (${drone.batteryPct}%) is below 45% dispatch minimum.`);
      return;
    }

    const sector = PATROL_SECTORS[selectedSector];
    setDrones((prev) => prev.map((d) => (
      d.droneId === droneId
        ? { ...d, status: 'PATROLLING', currentSector: selectedSector }
        : d
    )));
    setFlightLogs((prev) => [
      { id: prev.length + 1, type: 'LAUNCH', droneId, detail: `${sector.label} (${sector.altitudeM}m AGL)` },
      ...prev,
    ]);
    setNotice(`${droneId} launched to ${sector.label}.`);
  };

  const handleDockDrone = (droneId) => {
    setDrones((prev) => prev.map((d) => (
      d.droneId === droneId
        ? { ...d, status: 'DOCKED', currentSector: null, missionsCompleted: d.missionsCompleted + 1 }
        : d
    )));
    setFlightLogs((prev) => [
      { id: prev.length + 1, type: 'DOCK', droneId, detail: 'Mission completed & docked' },
      ...prev,
    ]);
    setNotice(`${droneId} docked safely.`);
  };

  const handleReportAnomaly = (e) => {
    e.preventDefault();
    if (!anomalyDesc.trim()) return;
    const newAnomaly = {
      anomalyId: `ANM-${String(anomalies.length + 1).padStart(4, '0')}`,
      droneId: anomalyDrone,
      sectorId: selectedSector,
      severity: anomalySeverity,
      description: anomalyDesc.trim(),
      resolved: false,
    };
    setAnomalies((prev) => [newAnomaly, ...prev]);
    setAnomalyDesc('');
    setNotice(`Logged ${newAnomaly.anomalyId} (${newAnomaly.severity}).`);
  };

  const handleResolveAnomaly = (anomalyId) => {
    setAnomalies((prev) => prev.map((a) => (
      a.anomalyId === anomalyId ? { ...a, resolved: true } : a
    )));
  };

  const tabs = [
    { id: 'fleet',     label: 'Fleet & Dispatch', icon: Radar },
    { id: 'anomalies', label: 'Anomalies',        icon: AlertTriangle },
    { id: 'logs',      label: 'Flight Log',       icon: ListChecks },
  ];

  return (
    <div className="bg-slate-950/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-900 via-slate-900 to-rose-950/25">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-300">
            <Radar className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold tracking-tight text-white">Drone Perimeter Security</h3>
            <p className="text-xs text-slate-400">
              {venueName} · <span className="font-mono text-slate-300">{venueId}</span>
            </p>
          </div>
        </div>

        <span
          className={`px-3 py-1 rounded-xl text-xs font-bold border ${
            flightSafe
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-red-500/15 text-red-300 border-red-500/30'
          }`}
        >
          {flightSafe ? 'AIRSPACE NOMINAL' : 'NO-FLY / HIGH WIND'}
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/40">
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400">Fleet Size</div>
          <div className="text-lg font-bold text-white mt-0.5">{drones.length}</div>
        </div>
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400">Active Patrols</div>
          <div className="text-lg font-bold text-emerald-300 mt-0.5">{stats.activePatrols}</div>
        </div>
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400">Missions Done</div>
          <div className="text-lg font-bold text-cyan-300 mt-0.5">{stats.missionsCompleted}</div>
        </div>
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400">Open Anomalies</div>
          <div className="text-lg font-bold text-amber-300 mt-0.5">{stats.openAnomalies}</div>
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
                  ? 'bg-rose-600 text-white'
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
          <div className="flex items-center justify-between rounded-xl border border-rose-700/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-300">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="p-5">
        {activeTab === 'fleet' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Target Patrol Sector</label>
                <select
                  value={selectedSector}
                  onChange={(e) => setSelectedSector(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-rose-500"
                >
                  {Object.values(PATROL_SECTORS).map((sec) => (
                    <option key={sec.id} value={sec.id}>{sec.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span className="flex items-center gap-1"><Wind className="w-3.5 h-3.5" /> Wind Speed</span>
                  <span className="font-mono text-slate-200">{windSpeedKmh} km/h</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={55}
                  value={windSpeedKmh}
                  onChange={(e) => setWindSpeedKmh(Number(e.target.value))}
                  className="w-full accent-rose-500"
                />
              </div>
              <div className="flex items-center">
                <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={airspaceClear}
                    onChange={(e) => setAirspaceClear(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950 text-rose-500"
                  />
                  Airspace Clear (No TFR)
                </label>
              </div>
            </div>

            <div className="space-y-2.5">
              {drones.map((drone) => (
                <div
                  key={drone.droneId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-white">{drone.droneId}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getDroneStatusBadge(drone.status)}`}>
                        {drone.status}
                      </span>
                      <span className="text-slate-400">{drone.model}</span>
                    </div>
                    <div className="text-slate-400 mt-1 flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Battery className="w-3.5 h-3.5 text-emerald-400" /> {drone.batteryPct}%
                      </span>
                      <span>Missions: {drone.missionsCompleted}</span>
                      {drone.currentSector && (
                        <span className="text-cyan-300">{PATROL_SECTORS[drone.currentSector]?.label}</span>
                      )}
                    </div>
                  </div>
                  {drone.status === 'DOCKED' ? (
                    <button
                      type="button"
                      onClick={() => handleLaunchDrone(drone.droneId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors"
                    >
                      <Play className="w-3.5 h-3.5" /> Launch Patrol
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDockDrone(drone.droneId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold transition-colors"
                    >
                      <Square className="w-3.5 h-3.5" /> Dock Drone
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'anomalies' && (
          <div className="space-y-4">
            <form onSubmit={handleReportAnomaly} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs">
              <select
                value={anomalyDrone}
                onChange={(e) => setAnomalyDrone(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
              >
                {drones.map((d) => (
                  <option key={d.droneId} value={d.droneId}>{d.droneId}</option>
                ))}
              </select>
              <select
                value={anomalySeverity}
                onChange={(e) => setAnomalySeverity(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
              <input
                type="text"
                placeholder="Anomaly description..."
                value={anomalyDesc}
                onChange={(e) => setAnomalyDesc(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
                required
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold"
              >
                Log Anomaly
              </button>
            </form>

            <div className="space-y-2">
              {anomalies.map((anm) => (
                <div
                  key={anm.anomalyId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <ShieldAlert className="w-4 h-4 text-amber-400" />
                    <span className="font-mono font-bold text-slate-300">{anm.anomalyId}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getSeverityBadge(anm.severity)}`}>
                      {anm.severity}
                    </span>
                    <span className="text-slate-200">{anm.description}</span>
                  </div>
                  {anm.resolved ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Resolved
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleResolveAnomaly(anm.anomalyId)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="space-y-2">
            {flightLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-cyan-300">{log.droneId}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold">{log.type}</span>
                </div>
                <span className="text-slate-400">{log.detail}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

DroneSecurityPatrolCard.propTypes = {
  venueId:       PropTypes.string,
  venueName:     PropTypes.string,
  initialDrones: PropTypes.arrayOf(
    PropTypes.shape({
      droneId:           PropTypes.string.isRequired,
      model:             PropTypes.string.isRequired,
      batteryPct:        PropTypes.number.isRequired,
      status:            PropTypes.string.isRequired,
      currentSector:     PropTypes.string,
      missionsCompleted: PropTypes.number.isRequired,
    }),
  ),
};

DroneSecurityPatrolCard.defaultProps = {
  venueId:   'VENUE-DEC16',
  venueName: 'National Floodlit Arena',
  initialDrones: [
    { droneId: 'DRN-01', model: 'AeroGuard-T4 Thermal', batteryPct: 86, status: 'PATROLLING', currentSector: 'NORTH_PERIMETER', missionsCompleted: 2 },
    { droneId: 'DRN-02', model: 'AeroGuard-T4 Thermal', batteryPct: 95, status: 'DOCKED',     currentSector: null,              missionsCompleted: 1 },
    { droneId: 'DRN-03', model: 'AeroGuard-X2 Optical', batteryPct: 38, status: 'DOCKED',     currentSector: null,              missionsCompleted: 3 },
  ],
};
