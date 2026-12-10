import { useState, useMemo } from 'react';
import {
  Bus,
  Zap,
  Users,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Navigation,
  Play,
} from 'lucide-react';
import PropTypes from 'prop-types';

// ---------------------------------------------------------------------------
// Constants mirroring matchDayTransportCoordinatorEngine
// ---------------------------------------------------------------------------

const VEHICLE_TYPES = {
  ELECTRIC_SHUTTLE: { id: 'ELECTRIC_SHUTTLE', label: 'Electric Fan Shuttle', capacity: 60, zeroEmission: true },
  PARK_RIDE_BUS:    { id: 'PARK_RIDE_BUS',    label: 'Park & Ride Coach',    capacity: 52, zeroEmission: false },
  TEAM_COACH:       { id: 'TEAM_COACH',       label: 'Team Luxury Coach',    capacity: 45, zeroEmission: false },
  OFFICIAL_MPV:     { id: 'OFFICIAL_MPV',     label: 'Match Official MPV',   capacity: 6,  zeroEmission: true },
};

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function MatchDayTransportCard({
  matchId,
  matchTitle,
  targetEgressMinutes,
  initialRoutes,
  initialConvoys,
}) {
  const [routes, setRoutes] = useState(() => initialRoutes);
  const [convoys, setConvoys] = useState(() => initialConvoys);
  const [dispatches, setDispatches] = useState([
    { dispatchId: 'TRP-0001', routeId: 'R-RAIL', boarded: 54, loadFactorPct: 90.0, zeroEmission: true },
    { dispatchId: 'TRP-0002', routeId: 'R-PARK', boarded: 46, loadFactorPct: 88.5, zeroEmission: false },
  ]);
  const [activeTab, setActiveTab] = useState('routes');
  const [waitingSpectators, setWaitingSpectators] = useState(1800);
  const [notice, setNotice] = useState(null);

  const stats = useMemo(() => {
    const totalPassengersMoved = dispatches.reduce((s, d) => s + d.boarded, 0);
    const zeroEmissionTrips = dispatches.filter((d) => d.zeroEmission).length;
    const zeroEmissionSharePct = dispatches.length > 0
      ? ((zeroEmissionTrips / dispatches.length) * 100).toFixed(1)
      : '0.0';
    const convoysArrived = convoys.filter((c) => c.arrived).length;

    const hourlyCapacity = routes.reduce((sum, r) => {
      const cap = VEHICLE_TYPES[r.vehicleType]?.capacity ?? 50;
      const tripsPerHr = 60 / Math.max(1, r.headwayMinutes);
      return sum + r.fleetCount * tripsPerHr * cap;
    }, 0);

    const estimatedEgressMins = hourlyCapacity > 0
      ? Math.ceil((waitingSpectators / hourlyCapacity) * 60)
      : 999;

    const slaMet = estimatedEgressMins <= targetEgressMinutes;

    return {
      totalPassengersMoved,
      zeroEmissionSharePct,
      convoysArrived,
      hourlyCapacity: Math.round(hourlyCapacity),
      estimatedEgressMins,
      slaMet,
    };
  }, [routes, convoys, dispatches, waitingSpectators, targetEgressMinutes]);

  const handleDispatchTrip = (routeId) => {
    const route = routes.find((r) => r.routeId === routeId);
    if (!route) return;

    const vehicle = VEHICLE_TYPES[route.vehicleType] ?? VEHICLE_TYPES.ELECTRIC_SHUTTLE;
    const boarded = Math.max(1, Math.round(vehicle.capacity * 0.85));
    const loadFactorPct = parseFloat(((boarded / vehicle.capacity) * 100).toFixed(1));
    const dispatchId = `TRP-${String(dispatches.length + 1).padStart(4, '0')}`;

    setRoutes((prev) => prev.map((r) => (
      r.routeId === routeId
        ? { ...r, tripsCompleted: r.tripsCompleted + 1, passengersMoved: r.passengersMoved + boarded }
        : r
    )));

    setDispatches((prev) => [
      { dispatchId, routeId, boarded, loadFactorPct, zeroEmission: vehicle.zeroEmission },
      ...prev,
    ]);

    setNotice(`Dispatched ${dispatchId} on ${routeId} (${boarded} passengers, ${loadFactorPct}% load).`);
  };

  const handleMarkConvoyArrived = (convoyId) => {
    setConvoys((prev) => prev.map((c) => (
      c.convoyId === convoyId ? { ...c, arrived: true } : c
    )));
    setNotice(`Convoy ${convoyId} cleared stadium perimeter gate.`);
  };

  const tabs = [
    { id: 'routes',  label: 'Shuttle Routes',   icon: Bus },
    { id: 'convoys', label: 'Team Convoys',     icon: Navigation },
    { id: 'egress',  label: 'Egress Estimator', icon: Clock },
  ];

  return (
    <div className="bg-slate-950/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950/30">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-300">
            <Bus className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold tracking-tight text-white">Matchday Transport &amp; Shuttles</h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                <Zap className="w-3 h-3" /> {stats.zeroEmissionSharePct}% Zero-Emission
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {matchTitle} · <span className="font-mono text-slate-300">{matchId}</span>
            </p>
          </div>
        </div>

        <span
          className={`px-3 py-1 rounded-xl text-xs font-bold border ${
            stats.slaMet
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
          }`}
        >
          {stats.slaMet ? 'EGRESS SLA ON TRACK' : 'SURGE STANDBY NEEDED'}
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/40">
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Bus className="w-3.5 h-3.5 text-indigo-400" /> Active Routes
          </div>
          <div className="text-lg font-bold text-white mt-0.5">{routes.length}</div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-cyan-400" /> Passengers Moved
          </div>
          <div className="text-lg font-bold text-cyan-300 mt-0.5">{stats.totalPassengersMoved}</div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Convoys Arrived
          </div>
          <div className="text-lg font-bold text-emerald-300 mt-0.5">
            {stats.convoysArrived} / {convoys.length}
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-amber-400" /> Est. Egress Time
          </div>
          <div className="text-lg font-bold text-amber-300 mt-0.5">{stats.estimatedEgressMins} min</div>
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
                  ? 'bg-indigo-600 text-white'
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
          <div className="flex items-center justify-between rounded-xl border border-indigo-700/40 bg-indigo-950/30 px-3 py-2 text-xs text-indigo-300">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="p-5">
        {activeTab === 'routes' && (
          <div className="space-y-3">
            {routes.map((route) => {
              const vehicle = VEHICLE_TYPES[route.vehicleType];
              return (
                <div
                  key={route.routeId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-indigo-300">{route.routeId}</span>
                      <span className="font-semibold text-white">
                        {route.origin} → {route.destination}
                      </span>
                      {vehicle?.zeroEmission && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                          EV
                        </span>
                      )}
                    </div>
                    <div className="text-slate-400 mt-1">
                      {vehicle?.label} · {route.fleetCount} buses · {route.headwayMinutes}m headway ·{' '}
                      <strong className="text-slate-200">{route.tripsCompleted} trips</strong> ({route.passengersMoved} pax)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDispatchTrip(route.routeId)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" /> Dispatch Trip
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'convoys' && (
          <div className="space-y-2.5">
            {convoys.map((convoy) => (
              <div
                key={convoy.convoyId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono font-bold text-indigo-300">{convoy.convoyId}</span>
                  <span className="font-semibold text-white">{convoy.label}</span>
                  <span className="text-slate-400">
                    Gate: {convoy.gateId} · ETA {convoy.etaMinutes}m
                  </span>
                </div>
                {convoy.arrived ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Arrived
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleMarkConvoyArrived(convoy.convoyId)}
                    className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold transition-colors"
                  >
                    Mark Arrived
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === 'egress' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Waiting Spectators at Full-Time</span>
                <span className="font-mono font-bold text-indigo-300">{waitingSpectators.toLocaleString()} pax</span>
              </div>
              <input
                type="range"
                min={400}
                max={5000}
                step={100}
                value={waitingSpectators}
                onChange={(e) => setWaitingSpectators(Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-slate-950 border border-slate-800 p-3">
                <div className="text-slate-400">Combined Hourly Capacity</div>
                <div className="text-base font-bold text-white mt-0.5">{stats.hourlyCapacity.toLocaleString()} pax/hr</div>
              </div>
              <div className="rounded-lg bg-slate-950 border border-slate-800 p-3">
                <div className="text-slate-400">Target Egress SLA</div>
                <div className="text-base font-bold text-cyan-300 mt-0.5">{targetEgressMinutes} minutes</div>
              </div>
            </div>

            {stats.slaMet ? (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-950/30 border border-emerald-700/40 px-3 py-2.5 text-xs text-emerald-300 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                Estimated clearance ({stats.estimatedEgressMins} min) meets the {targetEgressMinutes}-minute SLA.
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl bg-amber-950/30 border border-amber-700/40 px-3 py-2.5 text-xs text-amber-300 font-semibold">
                <AlertTriangle className="w-4 h-4" />
                Estimated clearance ({stats.estimatedEgressMins} min) exceeds SLA — deploy standby reserve coaches.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

MatchDayTransportCard.propTypes = {
  matchId:             PropTypes.string,
  matchTitle:          PropTypes.string,
  targetEgressMinutes: PropTypes.number,
  initialRoutes:       PropTypes.arrayOf(
    PropTypes.shape({
      routeId:         PropTypes.string.isRequired,
      origin:          PropTypes.string.isRequired,
      destination:     PropTypes.string.isRequired,
      vehicleType:     PropTypes.string.isRequired,
      fleetCount:      PropTypes.number.isRequired,
      headwayMinutes:  PropTypes.number.isRequired,
      tripsCompleted:  PropTypes.number.isRequired,
      passengersMoved: PropTypes.number.isRequired,
    }),
  ),
  initialConvoys: PropTypes.arrayOf(
    PropTypes.shape({
      convoyId:   PropTypes.string.isRequired,
      label:      PropTypes.string.isRequired,
      etaMinutes: PropTypes.number.isRequired,
      gateId:     PropTypes.string.isRequired,
      arrived:    PropTypes.bool.isRequired,
    }),
  ),
};

MatchDayTransportCard.defaultProps = {
  matchId:             'MATCH-DEC11',
  matchTitle:          'Premier Cup Final — Spectator & Convoy Logistics',
  targetEgressMinutes: 45,
  initialRoutes: [
    { routeId: 'R-RAIL', origin: 'Central Station', destination: 'North Gate',  vehicleType: 'ELECTRIC_SHUTTLE', fleetCount: 6, headwayMinutes: 8,  tripsCompleted: 1, passengersMoved: 54 },
    { routeId: 'R-PARK', origin: 'West Park & Ride', destination: 'South Plaza', vehicleType: 'PARK_RIDE_BUS',    fleetCount: 4, headwayMinutes: 12, tripsCompleted: 1, passengersMoved: 46 },
  ],
  initialConvoys: [
    { convoyId: 'CNV-001', label: 'Home Squad Coach',    etaMinutes: 12, gateId: 'Players-Tunnel-Gate', arrived: true },
    { convoyId: 'CNV-002', label: 'Away Squad Coach',    etaMinutes: 18, gateId: 'Players-Tunnel-Gate', arrived: false },
    { convoyId: 'CNV-003', label: 'Match Officials MPV', etaMinutes: 25, gateId: 'Officials-Gate-B',    arrived: false },
  ],
};
