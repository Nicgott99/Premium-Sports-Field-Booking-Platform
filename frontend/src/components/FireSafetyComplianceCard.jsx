import { useState, useMemo } from 'react';
import {
  Flame,
  DoorOpen,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Timer,
} from 'lucide-react';
import PropTypes from 'prop-types';

// ---------------------------------------------------------------------------
// Constants mirroring venueFireSafetyComplianceEngine
// ---------------------------------------------------------------------------

const MAX_EVACUATION_MINUTES = 8.0;

function getExitBadge(status) {
  if (status === 'CLEAR') return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  if (status === 'OBSTRUCTED') return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  return 'bg-red-500/15 text-red-300 border-red-500/30';
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function FireSafetyComplianceCard({ venueId, venueName, initialExits }) {
  const [exits, setExits] = useState(() => initialExits);
  const [extinguishersPassed, setExtinguishersPassed] = useState(48);
  const [extinguishersTotal] = useState(48);
  const [drillMinutes, setDrillMinutes] = useState(6.4);
  const [notice, setNotice] = useState(null);

  const compliance = useMemo(() => {
    const clearCount = exits.filter((e) => e.status === 'CLEAR').length;
    const allExitsClear = exits.length > 0 && clearCount === exits.length;
    const extinguishersOk = extinguishersPassed === extinguishersTotal;
    const drillOk = drillMinutes <= MAX_EVACUATION_MINUTES;
    const certified = allExitsClear && extinguishersOk && drillOk;
    return { clearCount, allExitsClear, extinguishersOk, drillOk, certified };
  }, [exits, extinguishersPassed, extinguishersTotal, drillMinutes]);

  const handleToggleExit = (exitId) => {
    setExits((prev) => prev.map((e) => {
      if (e.exitId !== exitId) return e;
      const nextStatus = e.status === 'CLEAR' ? 'OBSTRUCTED' : 'CLEAR';
      return { ...e, status: nextStatus };
    }));
    setNotice(`Updated inspection status for ${exitId}.`);
  };

  return (
    <div className="bg-slate-950/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-900 via-slate-900 to-orange-950/25">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-300">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold tracking-tight text-white">Fire Safety &amp; Egress</h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> Green Guide
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {venueName} · <span className="font-mono text-slate-300">{venueId}</span>
            </p>
          </div>
        </div>

        <span
          className={`px-3 py-1 rounded-xl text-xs font-bold border ${
            compliance.certified
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-red-500/15 text-red-300 border-red-500/30'
          }`}
        >
          {compliance.certified ? 'CERTIFICATE ISSUED' : 'ACTION REQUIRED'}
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3 px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/40">
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <DoorOpen className="w-3.5 h-3.5 text-emerald-400" /> Clear Exits
          </div>
          <div className="text-lg font-bold text-white mt-0.5">
            {compliance.clearCount} / {exits.length}
          </div>
        </div>
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400">Extinguishers</div>
          <div className="text-lg font-bold text-cyan-300 mt-0.5">
            {extinguishersPassed} / {extinguishersTotal}
          </div>
        </div>
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Timer className="w-3.5 h-3.5 text-amber-400" /> Drill Time
          </div>
          <div className={`text-lg font-bold mt-0.5 ${compliance.drillOk ? 'text-emerald-300' : 'text-red-400'}`}>
            {drillMinutes} min
          </div>
        </div>
      </div>

      {notice && (
        <div className="px-5 pt-3">
          <div className="flex items-center justify-between rounded-xl border border-orange-700/40 bg-orange-950/30 px-3 py-2 text-xs text-orange-300">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="p-5 space-y-4 text-xs">
        <div className="space-y-2">
          {exits.map((exit) => (
            <div key={exit.exitId} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
              <div>
                <span className="font-mono font-bold text-white">{exit.exitId}</span>
                <span className="text-slate-400 ml-2">{exit.stand} Stand</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getExitBadge(exit.status)}`}>
                  {exit.status}
                </span>
                <button
                  type="button"
                  onClick={() => handleToggleExit(exit.exitId)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                >
                  Toggle
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
          <div>
            <div className="flex justify-between text-slate-400 mb-1">
              <span>Extinguishers Passed</span>
              <span className="font-mono text-slate-200">{extinguishersPassed}/{extinguishersTotal}</span>
            </div>
            <input
              type="range"
              min={40}
              max={extinguishersTotal}
              value={extinguishersPassed}
              onChange={(e) => setExtinguishersPassed(Number(e.target.value))}
              className="w-full accent-orange-500"
            />
          </div>
          <div>
            <div className="flex justify-between text-slate-400 mb-1">
              <span>Evacuation Drill (SLA &le; 8.0m)</span>
              <span className="font-mono text-slate-200">{drillMinutes} min</span>
            </div>
            <input
              type="range"
              min={4.0}
              max={10.5}
              step={0.2}
              value={drillMinutes}
              onChange={(e) => setDrillMinutes(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </div>
        </div>

        {compliance.certified ? (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-950/30 border border-emerald-700/40 px-3 py-2.5 text-emerald-300 font-semibold">
            <CheckCircle2 className="w-4 h-4" />
            All Green Guide fire safety checks passed — cleared for spectator admission.
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl bg-red-950/30 border border-red-700/40 px-3 py-2.5 text-red-300 font-semibold">
            <AlertTriangle className="w-4 h-4" />
            Compliance hold: resolve obstructed exits, extinguisher faults, or drill SLA before opening gates.
          </div>
        )}
      </div>
    </div>
  );
}

FireSafetyComplianceCard.propTypes = {
  venueId:      PropTypes.string,
  venueName:    PropTypes.string,
  initialExits: PropTypes.arrayOf(
    PropTypes.shape({
      exitId: PropTypes.string.isRequired,
      stand:  PropTypes.string.isRequired,
      status: PropTypes.string.isRequired,
    }),
  ),
};

FireSafetyComplianceCard.defaultProps = {
  venueId:   'VENUE-JAN01',
  venueName: 'National Floodlit Arena',
  initialExits: [
    { exitId: 'EXIT-N1', stand: 'North', status: 'CLEAR' },
    { exitId: 'EXIT-S1', stand: 'South', status: 'CLEAR' },
    { exitId: 'EXIT-E1', stand: 'East',  status: 'CLEAR' },
    { exitId: 'EXIT-W1', stand: 'West',  status: 'CLEAR' },
  ],
};
