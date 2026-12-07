import { useState, useMemo } from 'react';
import {
  Camera,
  Watch,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Activity,
  ShieldCheck,
  Play,
  Sliders,
  ListChecks,
} from 'lucide-react';
import PropTypes from 'prop-types';

// ---------------------------------------------------------------------------
// Constants mirroring pitchGoalLineDetectionEngine
// ---------------------------------------------------------------------------

const FIFA_GLT_STANDARDS = {
  MIN_CAMERAS_PER_GOAL: 7,
  MAX_ALERT_LATENCY_MS: 1000,
  MAX_TOLERANCE_MM:     15,
  BALL_RADIUS_MM:       110,
};

const GLT_STATUS = {
  UNINITIALIZED: 'UNINITIALIZED',
  CALIBRATED:    'CALIBRATED',
  ACTIVE:        'ACTIVE',
  FAULT:         'FAULT',
};

const VERDICT_TYPES = {
  GOAL:     'GOAL',
  NO_GOAL:  'NO_GOAL',
  OCCLUDED: 'OCCLUDED',
};

// ---------------------------------------------------------------------------
// Pure Helpers
// ---------------------------------------------------------------------------

function getStatusBadgeClasses(status) {
  const map = {
    ACTIVE:        'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    CALIBRATED:    'bg-blue-500/15 text-blue-300 border-blue-500/30',
    UNINITIALIZED: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    FAULT:         'bg-red-500/15 text-red-300 border-red-500/30',
  };
  return map[status] ?? map.UNINITIALIZED;
}

function getVerdictBadgeClasses(verdict) {
  if (verdict === VERDICT_TYPES.GOAL) {
    return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  }
  if (verdict === VERDICT_TYPES.NO_GOAL) {
    return 'bg-slate-500/15 text-slate-300 border-slate-500/30';
  }
  return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
}

function evaluateCrossing(centerPastLineMm, visibleCameras) {
  if (visibleCameras < 2) {
    return { verdict: VERDICT_TYPES.OCCLUDED, clearanceMm: 0, confidencePct: 0 };
  }
  const clearanceMm = parseFloat((centerPastLineMm - FIFA_GLT_STANDARDS.BALL_RADIUS_MM).toFixed(1));
  const verdict = clearanceMm >= 0 ? VERDICT_TYPES.GOAL : VERDICT_TYPES.NO_GOAL;
  const confidencePct = parseFloat(Math.min(99.9, 82 + visibleCameras * 2.5).toFixed(1));
  return { verdict, clearanceMm, confidencePct };
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function GoalLineDetectionCard({ matchId, matchTitle, initialIncidents }) {
  const [goals, setGoals] = useState({
    NORTH_GOAL: { goalEnd: 'NORTH_GOAL', label: 'North Goal', status: GLT_STATUS.CALIBRATED, onlineCameras: 7, errorMm: 2.8 },
    SOUTH_GOAL: { goalEnd: 'SOUTH_GOAL', label: 'South Goal', status: GLT_STATUS.CALIBRATED, onlineCameras: 7, errorMm: 3.1 },
  });

  const [watches, setWatches] = useState([
    { role: 'REFEREE',         watchId: 'WATCH-REF-01', paired: true, lastAlertAt: null },
    { role: 'ASSISTANT_1',     watchId: 'WATCH-AR1-02', paired: true, lastAlertAt: null },
    { role: 'ASSISTANT_2',     watchId: 'WATCH-AR2-03', paired: true, lastAlertAt: null },
    { role: 'FOURTH_OFFICIAL', watchId: 'WATCH-4TH-04', paired: true, lastAlertAt: null },
  ]);

  const [incidents, setIncidents] = useState(() => initialIncidents);
  const [activeTab, setActiveTab] = useState('calibration');
  const [notice, setNotice] = useState(null);

  // Simulator state
  const [simGoalEnd, setSimGoalEnd] = useState('NORTH_GOAL');
  const [simMinute, setSimMinute] = useState(64);
  const [simCenterMm, setSimCenterMm] = useState(118);
  const [simCameras, setSimCameras] = useState(7);
  const [simLatency, setSimLatency] = useState(395);

  const stats = useMemo(() => {
    const totalCameras = goals.NORTH_GOAL.onlineCameras + goals.SOUTH_GOAL.onlineCameras;
    const pairedWatches = watches.filter((w) => w.paired).length;
    const goalsAwarded = incidents.filter((i) => i.verdict === VERDICT_TYPES.GOAL).length;
    const avgLatencyMs = incidents.length > 0
      ? Math.round(incidents.reduce((s, i) => s + i.latencyMs, 0) / incidents.length)
      : 0;
    const bothActive = goals.NORTH_GOAL.status === GLT_STATUS.ACTIVE && goals.SOUTH_GOAL.status === GLT_STATUS.ACTIVE;
    return { totalCameras, pairedWatches, goalsAwarded, avgLatencyMs, bothActive };
  }, [goals, watches, incidents]);

  const handleCalibrate = (goalEnd) => {
    const simulatedError = goalEnd === 'NORTH_GOAL' ? 2.4 : 2.9;
    setGoals((prev) => ({
      ...prev,
      [goalEnd]: { ...prev[goalEnd], status: GLT_STATUS.CALIBRATED, errorMm: simulatedError },
    }));
    setNotice(`Calibrated ${goals[goalEnd].label} (${simulatedError}mm optical error — FIFA pass).`);
  };

  const handleActivateMatch = () => {
    const canActivate = Object.values(goals).every(
      (g) => g.status === GLT_STATUS.CALIBRATED || g.status === GLT_STATUS.ACTIVE,
    );
    if (!canActivate) {
      setNotice('Both goal ends must be calibrated before activating live GLT.');
      return;
    }
    setGoals((prev) => ({
      NORTH_GOAL: { ...prev.NORTH_GOAL, status: GLT_STATUS.ACTIVE },
      SOUTH_GOAL: { ...prev.SOUTH_GOAL, status: GLT_STATUS.ACTIVE },
    }));
    setNotice(`Live 500fps GLT activated for ${matchId}.`);
  };

  const handleSimulateIncident = (e) => {
    e.preventDefault();
    const evaluation = evaluateCrossing(simCenterMm, simCameras);
    const now = new Date().toISOString();
    const isGoal = evaluation.verdict === VERDICT_TYPES.GOAL;

    if (isGoal) {
      setWatches((prev) => prev.map((w) => (w.paired ? { ...w, lastAlertAt: now } : w)));
    }

    const newIncident = {
      incidentId: `GLT-${String(incidents.length + 1).padStart(4, '0')}`,
      goalEnd: simGoalEnd,
      minute: simMinute,
      centerPastLineMm: simCenterMm,
      clearanceMm: evaluation.clearanceMm,
      verdict: evaluation.verdict,
      confidencePct: evaluation.confidencePct,
      latencyMs: simLatency,
      slaCompliant: simLatency <= FIFA_GLT_STANDARDS.MAX_ALERT_LATENCY_MS,
      watchesNotified: isGoal ? stats.pairedWatches : 0,
    };

    setIncidents((prev) => [newIncident, ...prev]);
    setNotice(
      isGoal
        ? `GOAL CONFIRMED (${newIncident.clearanceMm}mm past line) — ${stats.pairedWatches} referee watches alerted in ${simLatency}ms.`
        : `${newIncident.verdict} (${newIncident.clearanceMm}mm) — no watch alert dispatched.`,
    );
  };

  const tabs = [
    { id: 'calibration', label: 'Calibration & Watches', icon: Camera },
    { id: 'simulator',   label: 'Goal-Mouth Simulator',  icon: Sliders },
    { id: 'audit',       label: 'Incident Audit',        icon: ListChecks },
  ];

  return (
    <div className="bg-slate-950/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/30">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300">
            <Camera className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold tracking-tight text-white">Goal-Line Technology (GLT)</h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> FIFA Quality Pro
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {matchTitle} · <span className="font-mono text-slate-300">{matchId}</span>
            </p>
          </div>
        </div>

        <span className={`px-3 py-1 rounded-xl text-xs font-bold border ${getStatusBadgeClasses(stats.bothActive ? GLT_STATUS.ACTIVE : GLT_STATUS.CALIBRATED)}`}>
          {stats.bothActive ? 'LIVE TRACKING' : 'CALIBRATED'}
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/40">
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Camera className="w-3.5 h-3.5 text-cyan-400" /> Optical Cameras
          </div>
          <div className="text-lg font-bold text-white mt-0.5">{stats.totalCameras} / 14</div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Watch className="w-3.5 h-3.5 text-blue-400" /> Referee Watches
          </div>
          <div className="text-lg font-bold text-blue-300 mt-0.5">{stats.pairedWatches} / 4</div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Goals Awarded
          </div>
          <div className="text-lg font-bold text-emerald-300 mt-0.5">{stats.goalsAwarded}</div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Activity className="w-3.5 h-3.5 text-amber-400" /> Avg Alert Latency
          </div>
          <div className="text-lg font-bold text-amber-300 mt-0.5">{stats.avgLatencyMs} ms</div>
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
                  ? 'bg-cyan-600 text-white'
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
          <div className="flex items-center justify-between rounded-xl border border-cyan-700/40 bg-cyan-950/30 px-3 py-2 text-xs text-cyan-300">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="p-5">
        {activeTab === 'calibration' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {Object.values(goals).map((goal) => (
                <div key={goal.goalEnd} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white">{goal.label}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusBadgeClasses(goal.status)}`}>
                      {goal.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">
                    Online Cameras: <strong className="text-slate-200">{goal.onlineCameras}/7</strong> · Error: <strong className="text-cyan-300">{goal.errorMm} mm</strong> (max 15mm)
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCalibrate(goal.goalEnd)}
                    className="w-full py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                  >
                    Run Optical Calibration
                  </button>
                </div>
              ))}
            </div>

            {!stats.bothActive && (
              <button
                type="button"
                onClick={handleActivateMatch}
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white flex items-center justify-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4" /> Activate Live Matchday GLT
              </button>
            )}

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Paired Referee Haptic Watches
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {watches.map((w) => (
                  <div key={w.watchId} className="flex items-center justify-between rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs">
                    <div>
                      <span className="font-mono font-bold text-cyan-300">{w.watchId}</span>
                      <span className="text-slate-400 ml-2">{w.role}</span>
                    </div>
                    <span className="text-emerald-300 font-semibold">Paired</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'simulator' && (
          <form onSubmit={handleSimulateIncident} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Goal End</label>
                <select
                  value={simGoalEnd}
                  onChange={(e) => setSimGoalEnd(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                >
                  <option value="NORTH_GOAL">North Goal</option>
                  <option value="SOUTH_GOAL">South Goal</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Match Minute</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={simMinute}
                  onChange={(e) => setSimMinute(Number(e.target.value) || 1)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Visible Cameras (2-7)</label>
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={simCameras}
                  onChange={(e) => setSimCameras(Math.max(1, Math.min(7, Number(e.target.value) || 1)))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Ball Center Past Goal Line (FIFA threshold: 110mm)</span>
                <span className="font-mono font-bold text-cyan-300">{simCenterMm} mm</span>
              </div>
              <input
                type="range"
                min={60}
                max={150}
                value={simCenterMm}
                onChange={(e) => setSimCenterMm(Number(e.target.value))}
                className="w-full accent-cyan-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Alert Dispatch Latency (SLA &lt; 1000ms)</span>
                <span className="font-mono font-bold text-amber-300">{simLatency} ms</span>
              </div>
              <input
                type="range"
                min={200}
                max={1200}
                step={15}
                value={simLatency}
                onChange={(e) => setSimLatency(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white transition-colors"
            >
              Evaluate Ball Crossing &amp; Dispatch Alert
            </button>
          </form>
        )}

        {activeTab === 'audit' && (
          <div className="space-y-2.5">
            {incidents.map((inc) => (
              <div
                key={inc.incidentId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono font-bold text-slate-300">{inc.incidentId}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getVerdictBadgeClasses(inc.verdict)}`}>
                    {inc.verdict}
                  </span>
                  <span className="text-slate-400">
                    {inc.minute}&apos; · {inc.goalEnd === 'NORTH_GOAL' ? 'North' : 'South'} · {inc.clearanceMm}mm
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">{inc.confidencePct}% conf</span>
                  <span className={`inline-flex items-center gap-1 font-mono ${inc.slaCompliant ? 'text-emerald-300' : 'text-red-400'}`}>
                    {inc.slaCompliant ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                    {inc.latencyMs}ms
                  </span>
                  {inc.watchesNotified > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5" /> {inc.watchesNotified} watches
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

GoalLineDetectionCard.propTypes = {
  matchId:          PropTypes.string,
  matchTitle:       PropTypes.string,
  initialIncidents: PropTypes.arrayOf(
    PropTypes.shape({
      incidentId:      PropTypes.string.isRequired,
      goalEnd:         PropTypes.string.isRequired,
      minute:          PropTypes.number.isRequired,
      clearanceMm:     PropTypes.number.isRequired,
      verdict:         PropTypes.string.isRequired,
      confidencePct:   PropTypes.number.isRequired,
      latencyMs:       PropTypes.number.isRequired,
      slaCompliant:    PropTypes.bool.isRequired,
      watchesNotified: PropTypes.number.isRequired,
    }),
  ),
};

GoalLineDetectionCard.defaultProps = {
  matchId:    'MATCH-DEC08',
  matchTitle: 'Premier Cup Final — Optical GLT Control',
  initialIncidents: [
    {
      incidentId: 'GLT-0001',
      goalEnd: 'NORTH_GOAL',
      minute: 38,
      clearanceMm: -6,
      verdict: 'NO_GOAL',
      confidencePct: 99.5,
      latencyMs: 390,
      slaCompliant: true,
      watchesNotified: 0,
    },
    {
      incidentId: 'GLT-0002',
      goalEnd: 'SOUTH_GOAL',
      minute: 74,
      clearanceMm: 18,
      verdict: 'GOAL',
      confidencePct: 99.5,
      latencyMs: 410,
      slaCompliant: true,
      watchesNotified: 4,
    },
  ],
};
