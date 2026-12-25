import { useState, useMemo } from 'react';
import {
  Recycle,
  CupSoda,
  Leaf,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Coins,
  Scale,
} from 'lucide-react';
import PropTypes from 'prop-types';

// ---------------------------------------------------------------------------
// Constants mirroring venueWasteRecyclingEngine
// ---------------------------------------------------------------------------

const WASTE_STREAMS = {
  RECYCLABLE_PLASTIC: { id: 'RECYCLABLE_PLASTIC', label: 'PET & HDPE Plastics',   diverted: true,  rebatePerKgGBP: 0.18 },
  ALUMINIUM_CANS:     { id: 'ALUMINIUM_CANS',     label: 'Aluminium Cans',        diverted: true,  rebatePerKgGBP: 0.65 },
  ORGANIC_COMPOST:    { id: 'ORGANIC_COMPOST',    label: 'Food & Organic Waste',  diverted: true,  rebatePerKgGBP: 0.05 },
  CARDBOARD_PAPER:    { id: 'CARDBOARD_PAPER',    label: 'Cardboard & Packaging', diverted: true,  rebatePerKgGBP: 0.12 },
  GENERAL_LANDFILL:   { id: 'GENERAL_LANDFILL',   label: 'Residual Landfill',     diverted: false, rebatePerKgGBP: -0.14 },
};

const CUP_DEPOSIT_GBP = 2.0;

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function WasteRecyclingCard({
  eventId,
  eventTitle,
  diversionTargetPct,
  initialStreamsKg,
  initialCups,
}) {
  const [streamsKg, setStreamsKg] = useState(() => initialStreamsKg);
  const [cups, setCups] = useState(() => initialCups);
  const [activeTab, setActiveTab] = useState('streams');
  const [notice, setNotice] = useState(null);

  // Collection form state
  const [selectedStream, setSelectedStream] = useState('ALUMINIUM_CANS');
  const [weightKg, setWeightKg] = useState(35);
  const [zone, setZone] = useState('North Concourse');

  // Cup return form state
  const [cupBatchCount, setCupBatchCount] = useState(100);

  const stats = useMemo(() => {
    let totalKg = 0;
    let divertedKg = 0;
    let netRebateGBP = 0;

    Object.entries(streamsKg).forEach(([id, kg]) => {
      const stream = WASTE_STREAMS[id];
      totalKg += kg;
      if (stream?.diverted) divertedKg += kg;
      netRebateGBP += kg * (stream?.rebatePerKgGBP ?? 0);
    });

    const diversionRatePct = totalKg > 0 ? parseFloat(((divertedKg / totalKg) * 100).toFixed(1)) : 0;
    const targetMet = diversionRatePct >= diversionTargetPct;
    const cupReturnRatePct = cups.issued > 0 ? parseFloat(((cups.returned / cups.issued) * 100).toFixed(1)) : 0;
    const unclaimedDepositsGBP = parseFloat(((cups.issued - cups.returned) * CUP_DEPOSIT_GBP).toFixed(2));

    return {
      totalKg: parseFloat(totalKg.toFixed(1)),
      divertedKg: parseFloat(divertedKg.toFixed(1)),
      diversionRatePct,
      targetMet,
      netRebateGBP: parseFloat(netRebateGBP.toFixed(2)),
      cupReturnRatePct,
      unclaimedDepositsGBP,
    };
  }, [streamsKg, cups, diversionTargetPct]);

  const handleLogWaste = (e) => {
    e.preventDefault();
    if (weightKg <= 0) return;
    setStreamsKg((prev) => ({
      ...prev,
      [selectedStream]: parseFloat(((prev[selectedStream] || 0) + weightKg).toFixed(2)),
    }));
    setNotice(`Logged ${weightKg} kg ${WASTE_STREAMS[selectedStream].label} from ${zone}.`);
  };

  const handleIssueCups = () => {
    if (cupBatchCount <= 0) return;
    setCups((prev) => ({ ...prev, issued: prev.issued + cupBatchCount }));
    setNotice(`Issued ${cupBatchCount} reusable cups (£${(cupBatchCount * CUP_DEPOSIT_GBP).toFixed(2)} deposit).`);
  };

  const handleReturnCups = () => {
    const refundable = Math.min(cupBatchCount, cups.issued - cups.returned);
    if (refundable <= 0) {
      setNotice('All issued cups have already been returned.');
      return;
    }
    setCups((prev) => ({ ...prev, returned: prev.returned + refundable }));
    setNotice(`Returned ${refundable} cups (£${(refundable * CUP_DEPOSIT_GBP).toFixed(2)} refunded).`);
  };

  const tabs = [
    { id: 'streams', label: 'Waste Streams',      icon: Recycle },
    { id: 'cups',    label: 'Reusable Cup Loop',  icon: CupSoda },
  ];

  return (
    <div className="bg-slate-950/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-900 via-slate-900 to-teal-950/30">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-300">
            <Recycle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold tracking-tight text-white">Waste &amp; Circular Cup Control</h3>
            <p className="text-xs text-slate-400">
              {eventTitle} · <span className="font-mono text-slate-300">{eventId}</span>
            </p>
          </div>
        </div>

        <span
          className={`px-3 py-1 rounded-xl text-xs font-bold border ${
            stats.targetMet
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
          }`}
        >
          {stats.targetMet ? 'ZERO-LANDFILL TARGET MET' : 'BELOW DIVERSION TARGET'}
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/40">
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Leaf className="w-3.5 h-3.5 text-emerald-400" /> Diversion Rate
          </div>
          <div className="text-lg font-bold text-emerald-300 mt-0.5">{stats.diversionRatePct}%</div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Scale className="w-3.5 h-3.5 text-teal-400" /> Total Sorted
          </div>
          <div className="text-lg font-bold text-white mt-0.5">{stats.totalKg} kg</div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <CupSoda className="w-3.5 h-3.5 text-cyan-400" /> Cup Return Rate
          </div>
          <div className="text-lg font-bold text-cyan-300 mt-0.5">{stats.cupReturnRatePct}%</div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Coins className="w-3.5 h-3.5 text-amber-400" /> Net Rebate
          </div>
          <div className="text-lg font-bold text-amber-300 mt-0.5">£{stats.netRebateGBP.toFixed(2)}</div>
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
                  ? 'bg-teal-600 text-white'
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
          <div className="flex items-center justify-between rounded-xl border border-teal-700/40 bg-teal-950/30 px-3 py-2 text-xs text-teal-300">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="p-5">
        {activeTab === 'streams' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleLogWaste} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3 text-xs h-fit">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-teal-400" />
                <h4 className="text-sm font-bold text-white">Log Waste Collection Batch</h4>
              </div>
              <select
                value={selectedStream}
                onChange={(e) => setSelectedStream(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
              >
                {Object.values(WASTE_STREAMS).map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value) || 0)}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
                />
                <input
                  type="text"
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-xl font-bold bg-teal-600 hover:bg-teal-500 text-white transition-colors"
              >
                Record Batch (kg)
              </button>
            </form>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2.5 text-xs">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Sorted Stream Breakdown
              </h4>
              {Object.entries(streamsKg).map(([id, kg]) => {
                const stream = WASTE_STREAMS[id];
                const pct = stats.totalKg > 0 ? Math.round((kg / stats.totalKg) * 100) : 0;
                return (
                  <div key={id} className="space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-300">{stream.label}</span>
                      <span className="font-mono font-semibold text-slate-200">{kg} kg ({pct}%)</span>
                    </div>
                    <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${stream.diverted ? 'bg-teal-500' : 'bg-rose-500'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'cups' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg bg-slate-950 border border-slate-800 p-3">
                <div className="text-slate-400">Cups Issued</div>
                <div className="text-base font-bold text-white mt-0.5">{cups.issued.toLocaleString()}</div>
              </div>
              <div className="rounded-lg bg-slate-950 border border-slate-800 p-3">
                <div className="text-slate-400">Cups Returned</div>
                <div className="text-base font-bold text-cyan-300 mt-0.5">{cups.returned.toLocaleString()}</div>
              </div>
              <div className="rounded-lg bg-slate-950 border border-slate-800 p-3">
                <div className="text-slate-400">Unclaimed Deposits</div>
                <div className="text-base font-bold text-amber-300 mt-0.5">£{stats.unclaimedDepositsGBP.toFixed(2)}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={1}
                value={cupBatchCount}
                onChange={(e) => setCupBatchCount(Math.max(1, Number(e.target.value) || 1))}
                className="w-32 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
              />
              <button
                type="button"
                onClick={handleIssueCups}
                className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold"
              >
                Issue Cups
              </button>
              <button
                type="button"
                onClick={handleReturnCups}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
              >
                Return Cups
              </button>
            </div>

            {stats.targetMet ? (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-950/30 border border-emerald-700/40 px-3 py-2 text-emerald-300 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                Diversion rate ({stats.diversionRatePct}%) meets the {diversionTargetPct}% zero-landfill target.
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl bg-amber-950/30 border border-amber-700/40 px-3 py-2 text-amber-300 font-semibold">
                <AlertTriangle className="w-4 h-4" />
                Diversion rate ({stats.diversionRatePct}%) is below the {diversionTargetPct}% target.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

WasteRecyclingCard.propTypes = {
  eventId:            PropTypes.string,
  eventTitle:         PropTypes.string,
  diversionTargetPct: PropTypes.number,
  initialStreamsKg:   PropTypes.objectOf(PropTypes.number),
  initialCups:        PropTypes.shape({
    issued:   PropTypes.number.isRequired,
    returned: PropTypes.number.isRequired,
  }),
};

WasteRecyclingCard.defaultProps = {
  eventId:            'EVT-DEC25',
  eventTitle:         'Boxing Day Fixture — Circular Waste Operations',
  diversionTargetPct: 85,
  initialStreamsKg: {
    RECYCLABLE_PLASTIC: 240,
    ALUMINIUM_CANS:     120,
    ORGANIC_COMPOST:    95,
    CARDBOARD_PAPER:    110,
    GENERAL_LANDFILL:   45,
  },
  initialCups: {
    issued:   1500,
    returned: 1320,
  },
};
