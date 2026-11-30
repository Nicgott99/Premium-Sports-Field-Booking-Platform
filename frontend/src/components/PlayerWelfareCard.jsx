import { useState, useMemo } from 'react';
import {
  Heart,
  Activity,
  Droplets,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Plus,
  ChevronDown,
  ChevronUp,
  Thermometer,
  Zap,
  Users,
  ClipboardList,
} from 'lucide-react';
import PropTypes from 'prop-types';

// ---------------------------------------------------------------------------
// Constants mirroring venuePlayerWelfareEngine
// ---------------------------------------------------------------------------

const INJURY_TYPES = ['MUSCULAR', 'LIGAMENT', 'BONE', 'CONCUSSION', 'LACERATION', 'CONTUSION', 'CRAMP', 'SPRAIN', 'OTHER'];
const INJURY_SEVERITIES = ['MINOR', 'MODERATE', 'SEVERE', 'SEASON_ENDING'];

const WELFARE_STATUS = {
  FIT:              'FIT',
  FIT_WITH_CAUTION: 'FIT_WITH_CAUTION',
  DOUBTFUL:         'DOUBTFUL',
  INJURED:          'INJURED',
  SUSPENDED:        'SUSPENDED',
  ILL:              'ILL',
};

const HYDRATION_STATUS = {
  OPTIMAL:             'OPTIMAL',
  ACCEPTABLE:          'ACCEPTABLE',
  DEHYDRATED:          'DEHYDRATED',
  SEVERELY_DEHYDRATED: 'SEVERELY_DEHYDRATED',
};

const FATIGUE_THRESHOLDS = { LOW: 30, MODERATE: 60, HIGH: 80 };
const MIN_RECOVERY_DAYS = 3;
const CONCUSSION_STAND_DOWN = 6;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function calcFatigueScore(minutesLast7, daysSinceLast, consecutiveDays) {
  const minuteLoad       = Math.min(100, (minutesLast7 / 450) * 70);
  const recoveryFactor   = Math.min(1, (daysSinceLast ?? 999) / MIN_RECOVERY_DAYS);
  const recoveryReduction = recoveryFactor * 20;
  const consecutivePenalty = Math.min(30, consecutiveDays * 5);
  return Math.round(Math.max(0, Math.min(100, minuteLoad - recoveryReduction + consecutivePenalty)));
}

function fatigueLevel(score) {
  if (score > FATIGUE_THRESHOLDS.HIGH)     return 'HIGH';
  if (score > FATIGUE_THRESHOLDS.MODERATE) return 'MODERATE';
  if (score > FATIGUE_THRESHOLDS.LOW)      return 'LOW';
  return 'RESTED';
}

function evalHydration(baseline, current) {
  const retained = current / baseline;
  if (retained >= 0.97) return HYDRATION_STATUS.OPTIMAL;
  if (retained >= 0.95) return HYDRATION_STATUS.ACCEPTABLE;
  if (retained >= 0.93) return HYDRATION_STATUS.DEHYDRATED;
  return HYDRATION_STATUS.SEVERELY_DEHYDRATED;
}

function estimateReturnDays(severity, isConcussion) {
  if (isConcussion) return Math.max(CONCUSSION_STAND_DOWN, 7);
  const map = { MINOR: 5, MODERATE: 21, SEVERE: 56, SEASON_ENDING: 180 };
  return map[severity] ?? 7;
}

function welfareConfig(status) {
  const map = {
    FIT:              { label: 'Fit',            color: 'text-emerald-300', bg: 'bg-emerald-500/15', border: 'border-emerald-500/30', bar: 'bg-emerald-500' },
    FIT_WITH_CAUTION: { label: 'Fit (Caution)', color: 'text-amber-300',   bg: 'bg-amber-500/15',   border: 'border-amber-500/30',   bar: 'bg-amber-500' },
    DOUBTFUL:         { label: 'Doubtful',       color: 'text-orange-300',  bg: 'bg-orange-500/15',  border: 'border-orange-500/30',  bar: 'bg-orange-500' },
    INJURED:          { label: 'Injured',        color: 'text-red-400',     bg: 'bg-red-500/15',     border: 'border-red-500/30',     bar: 'bg-red-500' },
    SUSPENDED:        { label: 'Suspended',      color: 'text-purple-400',  bg: 'bg-purple-500/15',  border: 'border-purple-500/30',  bar: 'bg-purple-500' },
    ILL:              { label: 'Ill',            color: 'text-rose-400',    bg: 'bg-rose-500/15',    border: 'border-rose-500/30',    bar: 'bg-rose-500' },
  };
  return map[status] ?? map.FIT;
}

function hydrationConfig(status) {
  const map = {
    OPTIMAL:             { label: 'Optimal',     color: 'text-cyan-300',    pct: 100 },
    ACCEPTABLE:          { label: 'Acceptable',  color: 'text-blue-300',    pct: 72  },
    DEHYDRATED:          { label: 'Dehydrated',  color: 'text-amber-400',   pct: 44  },
    SEVERELY_DEHYDRATED: { label: 'Severe',      color: 'text-red-400',     pct: 16  },
  };
  return map[status] ?? map.OPTIMAL;
}

function fatigueBg(level) {
  if (level === 'HIGH')     return 'bg-red-500';
  if (level === 'MODERATE') return 'bg-amber-500';
  if (level === 'LOW')      return 'bg-blue-500';
  return 'bg-emerald-500';
}

function WelfareBadge({ status }) {
  const conf = welfareConfig(status);
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${conf.bg} ${conf.border} ${conf.color}`}>
      {conf.label}
    </span>
  );
}
WelfareBadge.propTypes = { status: PropTypes.string.isRequired };

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function PlayerWelfareCard({ matchId, matchKickoffAt, initialPlayers }) {
  const [players, setPlayers] = useState(initialPlayers);
  const [selected, setSelected] = useState(initialPlayers[0]?.playerId ?? null);
  const [expanded, setExpanded] = useState(null);

  // Injury form
  const [injType,    setInjType]    = useState(INJURY_TYPES[0]);
  const [injSev,     setInjSev]     = useState(INJURY_SEVERITIES[0]);
  const [injBody,    setInjBody]    = useState('');
  const [injDesc,    setInjDesc]    = useState('');
  const [injSuccess, setInjSuccess] = useState(false);

  // Hydration / weight form
  const [newWeight,  setNewWeight]  = useState('');

  // Clearance form
  const [clearedBy,  setClearedBy]  = useState('');
  const [clearNotes, setClearNotes] = useState('');

  // Assessment panel
  const [minutesLast7, setMinutesLast7] = useState(90);
  const [consecutiveDays, setConsecutiveDays] = useState(1);
  const [showAssessment, setShowAssessment] = useState(false);

  // -------------------------------------------------------------------------
  // Derived
  // -------------------------------------------------------------------------

  const selectedPlayer = useMemo(() => players.find((p) => p.playerId === selected), [players, selected]);

  const squadStats = useMemo(() => ({
    total:    players.length,
    fit:      players.filter((p) => p.welfareStatus === WELFARE_STATUS.FIT).length,
    injured:  players.filter((p) => p.welfareStatus === WELFARE_STATUS.INJURED).length,
    doubtful: players.filter((p) => [WELFARE_STATUS.DOUBTFUL, WELFARE_STATUS.FIT_WITH_CAUTION].includes(p.welfareStatus)).length,
  }), [players]);

  const assessment = useMemo(() => {
    if (!selectedPlayer || !showAssessment) return null;
    const daysSinceLast = selectedPlayer.lastMatchAt
      ? (new Date(matchKickoffAt) - new Date(selectedPlayer.lastMatchAt)) / (1000 * 60 * 60 * 24)
      : null;
    const score = calcFatigueScore(minutesLast7, daysSinceLast ?? 999, consecutiveDays);
    const level = fatigueLevel(score);
    const hydStatus = evalHydration(selectedPlayer.baselineWeightKg, selectedPlayer.currentWeightKg);

    const flags = [];
    if (selectedPlayer.welfareStatus === WELFARE_STATUS.INJURED) flags.push('Active injury recorded');
    if (selectedPlayer.clearanceStatus === 'PENDING')            flags.push('Clearance pending sign-off');
    if (selectedPlayer.clearanceStatus === 'NOT_CLEARED')        flags.push('Medical clearance withheld');
    if (level === 'HIGH')                                         flags.push(`High fatigue (${score}/100)`);
    if (hydStatus === HYDRATION_STATUS.DEHYDRATED)               flags.push('Dehydrated');
    if (hydStatus === HYDRATION_STATUS.SEVERELY_DEHYDRATED)      flags.push('SEVERELY dehydrated — do not play');
    if (daysSinceLast !== null && daysSinceLast < MIN_RECOVERY_DAYS) {
      flags.push(`Only ${Math.round(daysSinceLast * 10) / 10} recovery days (min ${MIN_RECOVERY_DAYS})`);
    }

    const available = flags.length === 0 || (flags.length === 1 && level === 'MODERATE' && selectedPlayer.welfareStatus === WELFARE_STATUS.FIT);
    return { score, level, hydStatus, daysSinceLast, flags, available };
  }, [selectedPlayer, showAssessment, matchKickoffAt, minutesLast7, consecutiveDays]);

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  function handleLogInjury() {
    if (!injBody.trim() || !selected) return;
    const isConcussion = injType === 'CONCUSSION';
    const injury = {
      injuryId:            `INJ-${Date.now()}`,
      injuryType:          injType,
      severity:            injSev,
      bodyPart:            injBody.trim(),
      description:         injDesc.trim(),
      occurredAt:          new Date().toISOString(),
      estimatedReturnDays: estimateReturnDays(injSev, isConcussion),
      clearanceRequired:   injSev !== 'MINOR' || isConcussion,
      resolvedAt:          null,
    };
    setPlayers((prev) => prev.map((p) =>
      p.playerId === selected
        ? { ...p, welfareStatus: WELFARE_STATUS.INJURED, clearanceStatus: injury.clearanceRequired ? 'PENDING' : 'NOT_REQUIRED', activeInjuries: [...p.activeInjuries, injury] }
        : p,
    ));
    setInjBody(''); setInjDesc(''); setInjSuccess(true);
    setTimeout(() => setInjSuccess(false), 3000);
  }

  function handleUpdateWeight() {
    const w = parseFloat(newWeight);
    if (isNaN(w) || w <= 0 || !selected) return;
    setPlayers((prev) => prev.map((p) => {
      if (p.playerId !== selected) return p;
      const hydStatus = evalHydration(p.baselineWeightKg, w);
      return {
        ...p,
        currentWeightKg: w,
        hydrationStatus: hydStatus,
        welfareStatus: hydStatus === HYDRATION_STATUS.SEVERELY_DEHYDRATED && p.welfareStatus === WELFARE_STATUS.FIT
          ? WELFARE_STATUS.FIT_WITH_CAUTION : p.welfareStatus,
      };
    }));
    setNewWeight('');
  }

  function handleResolveInjury(injuryId) {
    setPlayers((prev) => prev.map((p) => {
      if (p.playerId !== selected) return p;
      const resolved   = p.activeInjuries.find((i) => i.injuryId === injuryId);
      const remaining  = p.activeInjuries.filter((i) => i.injuryId !== injuryId);
      return {
        ...p,
        activeInjuries: remaining,
        injuryHistory:  [...p.injuryHistory, { ...resolved, resolvedAt: new Date().toISOString() }],
        welfareStatus:  remaining.length > 0 ? WELFARE_STATUS.INJURED : WELFARE_STATUS.FIT_WITH_CAUTION,
        clearanceStatus: remaining.length > 0 ? 'PENDING' : 'PENDING',
      };
    }));
  }

  function handleGrantClearance() {
    if (!clearedBy.trim() || !selected) return;
    setPlayers((prev) => prev.map((p) =>
      p.playerId === selected && p.activeInjuries.length === 0
        ? { ...p, welfareStatus: WELFARE_STATUS.FIT, clearanceStatus: 'CLEARED', clearanceNotes: `Cleared by ${clearedBy.trim()}${clearNotes ? ': ' + clearNotes : ''}` }
        : p,
    ));
    setClearedBy(''); setClearNotes('');
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="bg-slate-950/95 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl w-full max-w-2xl">
      {/* Accent bar */}
      <div className="h-1 bg-gradient-to-r from-green-500 via-emerald-400 to-teal-500" />

      {/* Header */}
      <div className="px-5 pt-4 pb-3 border-b border-slate-800/60 flex items-start gap-3">
        <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 mt-0.5">
          <Heart className="w-5 h-5 text-emerald-400" />
        </div>
        <div className="flex-1">
          <h2 className="text-base font-bold text-slate-100 leading-tight">Player Welfare</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Match <span className="font-mono text-emerald-400">{matchId}</span>
            <span className="mx-1.5 text-slate-600">·</span>
            Kickoff <span className="text-slate-300">{new Date(matchKickoffAt).toLocaleString()}</span>
          </p>
        </div>
        <div className="flex gap-1.5 text-xs flex-shrink-0">
          <span className="px-2 py-1 rounded-lg bg-emerald-900/30 text-emerald-300 border border-emerald-700/30">{squadStats.fit} fit</span>
          <span className="px-2 py-1 rounded-lg bg-amber-900/20 text-amber-300 border border-amber-700/30">{squadStats.doubtful} caution</span>
          <span className="px-2 py-1 rounded-lg bg-red-900/20 text-red-400 border border-red-700/30">{squadStats.injured} injured</span>
        </div>
      </div>

      {/* Player selector grid */}
      <div className="px-5 py-3 border-b border-slate-800/40">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-2">Squad</p>
        <div className="grid grid-cols-3 gap-1.5 max-h-44 overflow-y-auto pr-1">
          {players.map((p) => {
            const conf = welfareConfig(p.welfareStatus);
            const isSelected = p.playerId === selected;
            return (
              <button key={p.playerId}
                onClick={() => setSelected(p.playerId)}
                className={`rounded-xl border px-2.5 py-2 text-left transition-all ${isSelected ? `${conf.bg} ${conf.border}` : 'bg-slate-800/40 border-slate-700/30 hover:border-slate-600/50'}`}>
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className={`text-xs font-bold font-mono ${conf.color}`}>#{p.squadNumber}</span>
                  <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${conf.bar}`} />
                </div>
                <p className="text-xs font-semibold text-slate-200 truncate">{p.playerName}</p>
                <p className="text-xs text-slate-500 truncate">{p.position}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected player detail */}
      {selectedPlayer && (
        <div className="px-5 py-3 border-b border-slate-800/40 space-y-3">
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest flex-1">
              {selectedPlayer.playerName} <span className="font-mono text-slate-500">#{selectedPlayer.squadNumber}</span>
            </p>
            <WelfareBadge status={selectedPlayer.welfareStatus} />
            {selectedPlayer.clearanceStatus === 'CLEARED' && (
              <span className="flex items-center gap-0.5 text-xs text-emerald-400"><ShieldCheck className="w-3.5 h-3.5" /> Cleared</span>
            )}
            {selectedPlayer.clearanceStatus === 'PENDING' && (
              <span className="flex items-center gap-0.5 text-xs text-amber-400"><AlertTriangle className="w-3.5 h-3.5" /> Clearance pending</span>
            )}
          </div>

          {/* Hydration + fatigue meters */}
          <div className="grid grid-cols-2 gap-3">
            {/* Hydration */}
            <div className="bg-slate-800/50 rounded-xl px-3 py-2">
              <div className="flex items-center gap-1.5 mb-1.5">
                <Droplets className={`w-3.5 h-3.5 ${hydrationConfig(selectedPlayer.hydrationStatus).color}`} />
                <span className="text-xs font-semibold text-slate-300">Hydration</span>
                <span className={`ml-auto text-xs font-bold ${hydrationConfig(selectedPlayer.hydrationStatus).color}`}>
                  {hydrationConfig(selectedPlayer.hydrationStatus).label}
                </span>
              </div>
              <div className="h-1.5 bg-slate-700/50 rounded-full overflow-hidden">
                <div className="h-full bg-cyan-500 rounded-full transition-all"
                  style={{ width: `${hydrationConfig(selectedPlayer.hydrationStatus).pct}%` }} />
              </div>
              <p className="text-xs text-slate-500 mt-1">{selectedPlayer.currentWeightKg} kg / {selectedPlayer.baselineWeightKg} kg base</p>
              <div className="flex gap-1 mt-1.5">
                <input type="number" value={newWeight} onChange={(e) => setNewWeight(e.target.value)}
                  placeholder="Current kg" step="0.1"
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-cyan-500" />
                <button onClick={handleUpdateWeight}
                  className="px-2 py-1 rounded-lg bg-cyan-700/50 hover:bg-cyan-600/60 text-xs text-cyan-300 border border-cyan-600/30 font-semibold transition-colors">
                  Update
                </button>
              </div>
            </div>

            {/* Active injuries */}
            <div className="bg-slate-800/50 rounded-xl px-3 py-2">
              <div className="flex items-center gap-1.5 mb-1.5">
                <Thermometer className="w-3.5 h-3.5 text-red-400" />
                <span className="text-xs font-semibold text-slate-300">Injuries</span>
                <span className="ml-auto text-xs font-bold text-red-400">{selectedPlayer.activeInjuries.length} active</span>
              </div>
              <div className="space-y-1 max-h-20 overflow-y-auto">
                {selectedPlayer.activeInjuries.length === 0 && (
                  <p className="text-xs text-slate-500 italic">No active injuries</p>
                )}
                {selectedPlayer.activeInjuries.map((inj) => (
                  <div key={inj.injuryId} className="flex items-center gap-1.5 text-xs">
                    <span className="text-red-400 truncate flex-1">{inj.bodyPart} ({inj.severity})</span>
                    <button onClick={() => handleResolveInjury(inj.injuryId)}
                      className="text-emerald-500 hover:text-emerald-400 flex-shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-1">{selectedPlayer.injuryHistory.length} in history</p>
            </div>
          </div>

          {/* Log injury form */}
          <div className="rounded-xl bg-slate-800/40 border border-slate-700/40 p-3 space-y-2">
            <p className="text-xs font-semibold text-slate-400 flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> Log Injury</p>
            <div className="grid grid-cols-2 gap-2">
              <select value={injType} onChange={(e) => setInjType(e.target.value)}
                className="bg-slate-900/60 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-red-500">
                {INJURY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <select value={injSev} onChange={(e) => setInjSev(e.target.value)}
                className="bg-slate-900/60 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-red-500">
                {INJURY_SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <input value={injBody} onChange={(e) => setInjBody(e.target.value)} placeholder="Body part"
                className="bg-slate-900/60 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-red-500" />
              <input value={injDesc} onChange={(e) => setInjDesc(e.target.value)} placeholder="Description (optional)"
                className="bg-slate-900/60 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-red-500" />
            </div>
            {injType === 'CONCUSSION' && (
              <div className="flex items-center gap-1.5 text-xs text-amber-300 bg-amber-900/20 border border-amber-700/30 rounded-lg px-2 py-1.5">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" /> FIFA CIDD: minimum {CONCUSSION_STAND_DOWN} day stand-down required.
              </div>
            )}
            {injSuccess ? (
              <div className="flex items-center gap-1.5 text-xs text-emerald-300"><CheckCircle2 className="w-4 h-4" /> Injury logged.</div>
            ) : (
              <button onClick={handleLogInjury} disabled={!injBody.trim()}
                className="w-full py-1.5 rounded-lg bg-red-800/40 hover:bg-red-700/50 border border-red-700/30 disabled:opacity-40 disabled:cursor-not-allowed text-xs text-red-300 font-semibold transition-colors">
                Log Injury
              </button>
            )}
          </div>

          {/* Clearance section */}
          {(selectedPlayer.clearanceStatus === 'PENDING' || selectedPlayer.clearanceStatus === 'NOT_CLEARED') && (
            <div className="rounded-xl bg-slate-800/40 border border-slate-700/40 p-3 space-y-2">
              <p className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Medical Clearance
              </p>
              {selectedPlayer.activeInjuries.length > 0 ? (
                <p className="text-xs text-amber-300 italic">Resolve all active injuries before granting clearance.</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <input value={clearedBy} onChange={(e) => setClearedBy(e.target.value)} placeholder="Medical officer name"
                      className="bg-slate-900/60 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500" />
                    <input value={clearNotes} onChange={(e) => setClearNotes(e.target.value)} placeholder="Notes (optional)"
                      className="bg-slate-900/60 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500" />
                  </div>
                  <button onClick={handleGrantClearance} disabled={!clearedBy.trim()}
                    className="w-full py-1.5 rounded-lg bg-emerald-800/40 hover:bg-emerald-700/50 border border-emerald-700/30 disabled:opacity-40 disabled:cursor-not-allowed text-xs text-emerald-300 font-semibold transition-colors flex items-center justify-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Grant Clearance
                  </button>
                </>
              )}
            </div>
          )}

          {/* Pre-match assessment toggle */}
          <button onClick={() => setShowAssessment((p) => !p)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-800/40 border border-slate-700/40 hover:bg-slate-700/40 transition-colors text-xs font-semibold text-slate-300">
            <span className="flex items-center gap-1.5"><ClipboardList className="w-3.5 h-3.5 text-blue-400" /> Pre-Match Fitness Assessment</span>
            {showAssessment ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
          </button>

          {showAssessment && assessment && (
            <div className="rounded-xl bg-slate-800/40 border border-slate-700/30 p-3 space-y-2">
              {/* Assessment inputs */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Minutes played (last 7 days)</label>
                  <input type="number" value={minutesLast7} min={0} max={630}
                    onChange={(e) => setMinutesLast7(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 block mb-1">Consecutive match days</label>
                  <input type="number" value={consecutiveDays} min={0} max={14}
                    onChange={(e) => setConsecutiveDays(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-blue-500" />
                </div>
              </div>

              {/* Fatigue score */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="flex items-center gap-1 text-slate-400"><Zap className="w-3 h-3" /> Fatigue</span>
                  <span className={`font-bold ${assessment.level === 'HIGH' ? 'text-red-400' : assessment.level === 'MODERATE' ? 'text-amber-400' : 'text-emerald-300'}`}>
                    {assessment.score}/100 — {assessment.level}
                  </span>
                </div>
                <div className="h-2 bg-slate-700/50 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all ${fatigueBg(assessment.level)}`} style={{ width: `${assessment.score}%` }} />
                </div>
              </div>

              {/* Flags */}
              {assessment.flags.length > 0 && (
                <div className="space-y-1">
                  {assessment.flags.map((f, i) => (
                    <div key={i} className="flex items-start gap-1.5 text-xs text-amber-300 bg-amber-900/20 border border-amber-700/30 rounded-lg px-2 py-1">
                      <AlertTriangle className="w-3 h-3 mt-0.5 flex-shrink-0" /> {f}
                    </div>
                  ))}
                </div>
              )}

              {/* Verdict */}
              <div className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold border ${assessment.available ? 'bg-emerald-900/20 border-emerald-700/30 text-emerald-300' : 'bg-red-900/20 border-red-700/30 text-red-300'}`}>
                {assessment.available ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                {assessment.available
                  ? (assessment.level === 'MODERATE' ? 'AVAILABLE — monitor during match' : 'AVAILABLE — full selection')
                  : 'NOT AVAILABLE — address flags before selection'}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Squad summary footer */}
      <div className="px-5 py-3">
        <div className="grid grid-cols-4 gap-2">
          {[
            { label: 'Squad',    value: squadStats.total,    color: 'text-slate-200',    icon: Users },
            { label: 'Fit',      value: squadStats.fit,      color: 'text-emerald-300',  icon: CheckCircle2 },
            { label: 'Caution',  value: squadStats.doubtful, color: 'text-amber-300',    icon: AlertTriangle },
            { label: 'Injured',  value: squadStats.injured,  color: 'text-red-400',      icon: Activity },
          ].map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.label} className="bg-slate-800/40 rounded-xl px-2 py-2 text-center">
                <Icon className={`w-3.5 h-3.5 mx-auto mb-0.5 ${s.color}`} />
                <div className={`text-sm font-bold ${s.color}`}>{s.value}</div>
                <div className="text-xs text-slate-500">{s.label}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

PlayerWelfareCard.propTypes = {
  matchId:        PropTypes.string,
  matchKickoffAt: PropTypes.string,
  initialPlayers: PropTypes.arrayOf(
    PropTypes.shape({
      playerId:         PropTypes.string.isRequired,
      playerName:       PropTypes.string.isRequired,
      squadNumber:      PropTypes.number.isRequired,
      position:         PropTypes.string.isRequired,
      baselineWeightKg: PropTypes.number.isRequired,
      currentWeightKg:  PropTypes.number,
      welfareStatus:    PropTypes.string,
      clearanceStatus:  PropTypes.string,
      clearanceNotes:   PropTypes.string,
      hydrationStatus:  PropTypes.string,
      activeInjuries:   PropTypes.array,
      injuryHistory:    PropTypes.array,
      lastMatchAt:      PropTypes.string,
    }),
  ),
};

PlayerWelfareCard.defaultProps = {
  matchId:        'MATCH-001',
  matchKickoffAt: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
  initialPlayers: [
    { playerId: 'PLR-001', playerName: 'James Hartley',  squadNumber: 1,  position: 'Goalkeeper', baselineWeightKg: 85.0, currentWeightKg: 84.5, welfareStatus: 'FIT',              clearanceStatus: 'NOT_REQUIRED', clearanceNotes: '', hydrationStatus: 'OPTIMAL',    activeInjuries: [], injuryHistory: [], lastMatchAt: null },
    { playerId: 'PLR-007', playerName: 'Marcus Webb',    squadNumber: 7,  position: 'Forward',    baselineWeightKg: 78.5, currentWeightKg: 76.8, welfareStatus: 'FIT_WITH_CAUTION', clearanceStatus: 'PENDING',       clearanceNotes: '', hydrationStatus: 'ACCEPTABLE', activeInjuries: [], injuryHistory: [], lastMatchAt: '2026-11-27T18:00:00Z' },
    { playerId: 'PLR-010', playerName: 'Leon Okafor',   squadNumber: 10, position: 'Midfielder', baselineWeightKg: 76.0, currentWeightKg: 75.5, welfareStatus: 'INJURED',          clearanceStatus: 'PENDING',       clearanceNotes: '', hydrationStatus: 'OPTIMAL',    activeInjuries: [{ injuryId: 'INJ-DEMO-1', injuryType: 'MUSCULAR', severity: 'MODERATE', bodyPart: 'Left Hamstring', description: 'Grade 2 strain', occurredAt: '2026-11-25T14:00:00Z', estimatedReturnDays: 21, clearanceRequired: true, resolvedAt: null }], injuryHistory: [], lastMatchAt: '2026-11-25T15:00:00Z' },
    { playerId: 'PLR-004', playerName: 'Rafi Torres',   squadNumber: 4,  position: 'Defender',   baselineWeightKg: 80.2, currentWeightKg: 80.0, welfareStatus: 'FIT',              clearanceStatus: 'NOT_REQUIRED', clearanceNotes: '', hydrationStatus: 'OPTIMAL',    activeInjuries: [], injuryHistory: [], lastMatchAt: '2026-11-26T17:00:00Z' },
    { playerId: 'PLR-009', playerName: 'Sam Chukwu',    squadNumber: 9,  position: 'Forward',    baselineWeightKg: 82.0, currentWeightKg: 79.0, welfareStatus: 'DOUBTFUL',         clearanceStatus: 'NOT_CLEARED',  clearanceNotes: 'Ankle assessed — not cleared', hydrationStatus: 'DEHYDRATED', activeInjuries: [], injuryHistory: [], lastMatchAt: '2026-11-24T19:00:00Z' },
  ],
};
