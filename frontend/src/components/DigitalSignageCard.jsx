import { useState, useMemo } from 'react';
import {
  Monitor,
  Navigation,
  Megaphone,
  AlertOctagon,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import PropTypes from 'prop-types';

// ---------------------------------------------------------------------------
// Constants mirroring venueDigitalSignageEngine
// ---------------------------------------------------------------------------

const DISPLAY_ZONES = {
  NORTH_CONCOURSE: { id: 'NORTH_CONCOURSE', label: 'North Concourse Displays' },
  SOUTH_PLAZA:     { id: 'SOUTH_PLAZA',     label: 'South Fan Plaza Totems' },
  EAST_TURNSTILES: { id: 'EAST_TURNSTILES', label: 'East Turnstile Headers' },
  VIP_ATRIUM:      { id: 'VIP_ATRIUM',      label: 'VIP Atrium Screens' },
};

function getModeBadge(mode) {
  const map = {
    WAYFINDING: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    SPONSOR_AD: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    MATCH_INFO: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    EMERGENCY:  'bg-red-500/15 text-red-300 border-red-500/30',
  };
  return map[mode] ?? map.MATCH_INFO;
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function DigitalSignageCard({ venueId, venueName, initialScreens }) {
  const [screens, setScreens] = useState(() => initialScreens);
  const [emergencyOverride, setEmergencyOverride] = useState(false);
  const [sponsorImpressions, setSponsorImpressions] = useState({ AeroSport: 4 });
  const [activeTab, setActiveTab] = useState('wayfinding');
  const [notice, setNotice] = useState(null);

  // Wayfinding state
  const [targetZone, setTargetZone] = useState('NORTH_CONCOURSE');
  const [recommendedGate, setRecommendedGate] = useState('Gate B');
  const [waitMinutes, setWaitMinutes] = useState(3);

  // Sponsor state
  const [sponsorName, setSponsorName] = useState('AeroSport');
  const [campaignText, setCampaignText] = useState('Official Matchday Ball');

  const stats = useMemo(() => {
    const onlineCount = screens.filter((s) => s.online).length;
    const totalImpressions = Object.values(sponsorImpressions).reduce((s, v) => s + v, 0);
    return { onlineCount, totalImpressions };
  }, [screens, sponsorImpressions]);

  const handlePushWayfinding = (e) => {
    e.preventDefault();
    if (emergencyOverride) {
      setNotice('Cannot push wayfinding while emergency override is active.');
      return;
    }
    setScreens((prev) => prev.map((s) => (
      s.zoneId === targetZone && s.online
        ? { ...s, mode: 'WAYFINDING', message: `Fastest Entry: ${recommendedGate} (~${waitMinutes} min wait)` }
        : s
    )));
    setNotice(`Updated ${DISPLAY_ZONES[targetZone].label} with ${recommendedGate} routing.`);
  };

  const handleRotateSponsor = (e) => {
    e.preventDefault();
    if (emergencyOverride || !sponsorName.trim()) return;
    const onlineCount = screens.filter((s) => s.online).length;
    setScreens((prev) => prev.map((s) => (
      s.online
        ? { ...s, mode: 'SPONSOR_AD', message: `${sponsorName.trim()}: ${campaignText.trim()}` }
        : s
    )));
    setSponsorImpressions((prev) => ({
      ...prev,
      [sponsorName.trim()]: (prev[sponsorName.trim()] || 0) + onlineCount,
    }));
    setNotice(`Rotated "${sponsorName.trim()}" across ${onlineCount} online displays.`);
  };

  const handleToggleEmergency = () => {
    const next = !emergencyOverride;
    setEmergencyOverride(next);
    setScreens((prev) => prev.map((s) => (
      s.online
        ? {
          ...s,
          mode: next ? 'EMERGENCY' : 'MATCH_INFO',
          message: next ? 'EMERGENCY: Proceed calmly to nearest marked exit.' : 'Normal matchday operations resumed.',
        }
        : s
    )));
    setNotice(next ? 'EMERGENCY OVERRIDE ACTIVE on all displays.' : 'Emergency override cleared.');
  };

  const tabs = [
    { id: 'wayfinding', label: 'Wayfinding', icon: Navigation },
    { id: 'sponsor',    label: 'Sponsor Ads', icon: Megaphone },
  ];

  return (
    <div className="bg-slate-950/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/25">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300">
            <Monitor className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold tracking-tight text-white">Digital Signage &amp; Wayfinding</h3>
            <p className="text-xs text-slate-400">
              {venueName} · <span className="font-mono text-slate-300">{venueId}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleEmergency}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
            emergencyOverride
              ? 'bg-red-600 text-white border-red-500'
              : 'bg-slate-900 text-rose-300 border-rose-500/40 hover:bg-rose-950/40'
          }`}
        >
          <AlertOctagon className="w-3.5 h-3.5" />
          {emergencyOverride ? 'Clear Emergency Override' : 'Emergency Override'}
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3 px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/40">
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400">Online Screens</div>
          <div className="text-lg font-bold text-white mt-0.5">{stats.onlineCount} / {screens.length}</div>
        </div>
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400">Sponsor Impressions</div>
          <div className="text-lg font-bold text-violet-300 mt-0.5">{stats.totalImpressions}</div>
        </div>
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Network Mode
          </div>
          <div className={`text-sm font-bold mt-1 ${emergencyOverride ? 'text-red-400' : 'text-emerald-300'}`}>
            {emergencyOverride ? 'EVACUATION' : 'NORMAL'}
          </div>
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
            <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5" /> {notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="p-5 space-y-4">
        {activeTab === 'wayfinding' && (
          <form onSubmit={handlePushWayfinding} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs">
            <select
              value={targetZone}
              onChange={(e) => setTargetZone(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
            >
              {Object.values(DISPLAY_ZONES).map((z) => (
                <option key={z.id} value={z.id}>{z.label}</option>
              ))}
            </select>
            <input
              type="text"
              value={recommendedGate}
              onChange={(e) => setRecommendedGate(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
              required
            />
            <input
              type="number"
              min={1}
              max={45}
              value={waitMinutes}
              onChange={(e) => setWaitMinutes(Number(e.target.value) || 1)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold"
            >
              Push Wayfinding
            </button>
          </form>
        )}

        {activeTab === 'sponsor' && (
          <form onSubmit={handleRotateSponsor} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs">
            <input
              type="text"
              value={sponsorName}
              onChange={(e) => setSponsorName(e.target.value)}
              placeholder="Sponsor name"
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
              required
            />
            <input
              type="text"
              value={campaignText}
              onChange={(e) => setCampaignText(e.target.value)}
              placeholder="Campaign headline"
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
              required
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-semibold"
            >
              Rotate Sponsor Slot
            </button>
          </form>
        )}

        {/* Screen Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {screens.map((scr) => (
            <div key={scr.screenId} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-white">{scr.screenId}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getModeBadge(scr.mode)}`}>
                  {scr.mode}
                </span>
              </div>
              <div className="text-slate-400">{DISPLAY_ZONES[scr.zoneId]?.label}</div>
              <div className="text-slate-200 font-medium truncate">{scr.message}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

DigitalSignageCard.propTypes = {
  venueId:        PropTypes.string,
  venueName:      PropTypes.string,
  initialScreens: PropTypes.arrayOf(
    PropTypes.shape({
      screenId: PropTypes.string.isRequired,
      zoneId:   PropTypes.string.isRequired,
      mode:     PropTypes.string.isRequired,
      message:  PropTypes.string.isRequired,
      online:   PropTypes.bool.isRequired,
    }),
  ),
};

DigitalSignageCard.defaultProps = {
  venueId:   'VENUE-DEC29',
  venueName: 'National Floodlit Arena',
  initialScreens: [
    { screenId: 'SCR-01', zoneId: 'NORTH_CONCOURSE', mode: 'WAYFINDING', message: 'Fastest Entry: Gate B (~3 min wait)', online: true },
    { screenId: 'SCR-02', zoneId: 'SOUTH_PLAZA',     mode: 'SPONSOR_AD', message: 'AeroSport: Official Matchday Ball',     online: true },
    { screenId: 'SCR-03', zoneId: 'EAST_TURNSTILES', mode: 'MATCH_INFO', message: 'Kickoff 19:45 · Turnstiles Open',       online: true },
    { screenId: 'SCR-04', zoneId: 'VIP_ATRIUM',      mode: 'MATCH_INFO', message: 'Welcome to Executive Hospitality',      online: true },
  ],
};
