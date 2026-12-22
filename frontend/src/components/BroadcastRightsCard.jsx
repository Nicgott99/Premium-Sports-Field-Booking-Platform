import { useState, useMemo } from 'react';
import {
  Tv,
  Radio,
  Wifi,
  ShieldAlert,
  CheckCircle2,
  Plus,
  CreditCard,
  Globe,
} from 'lucide-react';
import PropTypes from 'prop-types';

// ---------------------------------------------------------------------------
// Constants mirroring venueBroadcastRightsEngine
// ---------------------------------------------------------------------------

const FEED_TIERS = {
  UHD_4K_HDR: { id: 'UHD_4K_HDR', label: '4K UHD HDR World Feed',  minBitrateMbps: 45, licenseFeeGBP: 18500 },
  HD_1080P:   { id: 'HD_1080P',   label: '1080p50 Broadcast Feed', minBitrateMbps: 20, licenseFeeGBP: 9500 },
  RADIO_ONLY: { id: 'RADIO_ONLY', label: 'Live Audio Commentary',  minBitrateMbps: 1,  licenseFeeGBP: 1800 },
};

function getUplinkStatus(bitrateMbps, minBitrateMbps) {
  if (bitrateMbps <= 0) return 'OFFLINE';
  if (bitrateMbps < minBitrateMbps) return 'DEGRADED';
  return 'LIVE';
}

function getUplinkBadge(status) {
  const map = {
    LIVE:     'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    DEGRADED: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    OFFLINE:  'bg-red-500/15 text-red-300 border-red-500/30',
  };
  return map[status] ?? map.OFFLINE;
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function BroadcastRightsCard({ matchId, matchTitle, blackoutRegions, initialBroadcasters }) {
  const [broadcasters, setBroadcasters] = useState(() => initialBroadcasters);
  const [activeTab, setActiveTab] = useState('feeds');
  const [notice, setNotice] = useState(null);

  // License form state
  const [networkName, setNetworkName] = useState('');
  const [region, setRegion] = useState('EU-WEST');
  const [feedTierId, setFeedTierId] = useState('HD_1080P');
  const [boothId, setBoothId] = useState('BOOTH-03');

  // Regional playback check
  const [testRegion, setTestRegion] = useState('LOCAL-50KM');

  const stats = useMemo(() => {
    const liveFeeds = broadcasters.filter(
      (b) => getUplinkStatus(b.bitrateMbps, FEED_TIERS[b.feedTierId].minBitrateMbps) === 'LIVE',
    ).length;
    const boothsOccupied = broadcasters.filter((b) => Boolean(b.boothId)).length;
    const totalRevenueGBP = broadcasters.reduce((s, b) => s + FEED_TIERS[b.feedTierId].licenseFeeGBP, 0);
    return { liveFeeds, boothsOccupied, totalRevenueGBP };
  }, [broadcasters]);

  const handleBitrateChange = (broadcasterId, newBitrate) => {
    setBroadcasters((prev) => prev.map((b) => (
      b.broadcasterId === broadcasterId ? { ...b, bitrateMbps: newBitrate } : b
    )));
  };

  const handleGrantLicense = (e) => {
    e.preventDefault();
    if (!networkName.trim()) return;
    if (blackoutRegions.includes(region.trim().toUpperCase())) {
      setNotice(`Blocked: ${region.toUpperCase()} is under active broadcast blackout.`);
      return;
    }

    const tier = FEED_TIERS[feedTierId];
    const newBroadcaster = {
      broadcasterId: `NET-${String(broadcasters.length + 1).padStart(2, '0')}`,
      networkName: networkName.trim(),
      region: region.trim().toUpperCase(),
      feedTierId,
      boothId: boothId || null,
      bitrateMbps: tier.minBitrateMbps + 5,
    };

    setBroadcasters((prev) => [...prev, newBroadcaster]);
    setNetworkName('');
    setNotice(`Licensed ${newBroadcaster.networkName} (${tier.label}) — £${tier.licenseFeeGBP.toLocaleString()}.`);
    setActiveTab('feeds');
  };

  const playbackAllowed = !blackoutRegions.includes(testRegion);

  const tabs = [
    { id: 'feeds',     label: 'Uplinks & Feeds',    icon: Wifi },
    { id: 'license',   label: 'Grant License',      icon: Plus },
    { id: 'blackouts', label: 'Blackouts & Booths', icon: Globe },
  ];

  return (
    <div className="bg-slate-950/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-900 via-slate-900 to-violet-950/30">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-300">
            <Tv className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold tracking-tight text-white">Broadcast Rights &amp; Uplinks</h3>
            <p className="text-xs text-slate-400">
              {matchTitle} · <span className="font-mono text-slate-300">{matchId}</span>
            </p>
          </div>
        </div>

        <span className="px-3 py-1 rounded-xl text-xs font-bold border bg-emerald-500/15 text-emerald-300 border-emerald-500/30">
          {stats.liveFeeds} / {broadcasters.length} FEEDS LIVE
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/40">
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400">Licensed Networks</div>
          <div className="text-lg font-bold text-white mt-0.5">{broadcasters.length}</div>
        </div>
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400">Live Uplinks</div>
          <div className="text-lg font-bold text-emerald-300 mt-0.5">{stats.liveFeeds}</div>
        </div>
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400">Booths Occupied</div>
          <div className="text-lg font-bold text-violet-300 mt-0.5">{stats.boothsOccupied} / 12</div>
        </div>
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <CreditCard className="w-3.5 h-3.5 text-amber-400" /> Rights Revenue
          </div>
          <div className="text-lg font-bold text-amber-300 mt-0.5">£{stats.totalRevenueGBP.toLocaleString()}</div>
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
                  ? 'bg-violet-600 text-white'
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
          <div className="flex items-center justify-between rounded-xl border border-violet-700/40 bg-violet-950/30 px-3 py-2 text-xs text-violet-300">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="p-5">
        {activeTab === 'feeds' && (
          <div className="space-y-3">
            {broadcasters.map((b) => {
              const tier = FEED_TIERS[b.feedTierId];
              const status = getUplinkStatus(b.bitrateMbps, tier.minBitrateMbps);
              return (
                <div key={b.broadcasterId} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-violet-300">{b.broadcasterId}</span>
                      <span className="font-bold text-white">{b.networkName}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getUplinkBadge(status)}`}>
                        {status}
                      </span>
                    </div>
                    <span className="text-slate-400">
                      {b.region} · {b.boothId ?? 'Remote'} · <strong className="text-slate-200">{tier.label}</strong>
                    </span>
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Uplink Bitrate (min {tier.minBitrateMbps} Mbps)</span>
                      <span className="font-mono font-bold text-slate-200">{b.bitrateMbps} Mbps</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={65}
                      value={b.bitrateMbps}
                      onChange={(e) => handleBitrateChange(b.broadcasterId, Number(e.target.value))}
                      className="w-full accent-violet-500"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'license' && (
          <form onSubmit={handleGrantLicense} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Network / Broadcaster Name</label>
                <input
                  type="text"
                  placeholder="e.g. EuroSport International"
                  value={networkName}
                  onChange={(e) => setNetworkName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
                  required
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Broadcast Region</label>
                <input
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
                  required
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Feed Tier</label>
                <select
                  value={feedTierId}
                  onChange={(e) => setFeedTierId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
                >
                  {Object.values(FEED_TIERS).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} (£{t.licenseFeeGBP.toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Commentary Booth</label>
                <input
                  type="text"
                  value={boothId}
                  onChange={(e) => setBoothId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded-xl font-bold bg-violet-600 hover:bg-violet-500 text-white transition-colors"
            >
              Grant Broadcast License
            </button>
          </form>
        )}

        {activeTab === 'blackouts' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Active Blackout Regions:</span>
              <div className="flex gap-1.5">
                {blackoutRegions.map((r) => (
                  <span key={r} className="px-2 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/30 font-mono">
                    {r}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-violet-400" />
              <select
                value={testRegion}
                onChange={(e) => setTestRegion(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
              >
                <option value="LOCAL-50KM">LOCAL-50KM (Stadium Vicinity)</option>
                <option value="UK-NATIONAL">UK-NATIONAL</option>
                <option value="EU-WEST">EU-WEST</option>
              </select>
            </div>

            {playbackAllowed ? (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-950/30 border border-emerald-700/40 px-3 py-2 text-emerald-300 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                Region {testRegion} cleared for live broadcast playback.
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl bg-red-950/30 border border-red-700/40 px-3 py-2 text-red-300 font-semibold">
                <ShieldAlert className="w-4 h-4" />
                Playback blocked: {testRegion} is under active blackout.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

BroadcastRightsCard.propTypes = {
  matchId:             PropTypes.string,
  matchTitle:          PropTypes.string,
  blackoutRegions:     PropTypes.arrayOf(PropTypes.string),
  initialBroadcasters: PropTypes.arrayOf(
    PropTypes.shape({
      broadcasterId: PropTypes.string.isRequired,
      networkName:   PropTypes.string.isRequired,
      region:        PropTypes.string.isRequired,
      feedTierId:    PropTypes.string.isRequired,
      boothId:       PropTypes.string,
      bitrateMbps:   PropTypes.number.isRequired,
    }),
  ),
};

BroadcastRightsCard.defaultProps = {
  matchId:         'MATCH-DEC23',
  matchTitle:      'Premier Cup Final — Global Broadcast Control',
  blackoutRegions: ['LOCAL-50KM'],
  initialBroadcasters: [
    { broadcasterId: 'SKY-UK', networkName: 'Sky Sports UHD',   region: 'UK-NATIONAL', feedTierId: 'UHD_4K_HDR', boothId: 'BOOTH-01', bitrateMbps: 52 },
    { broadcasterId: 'BBC-5L', networkName: 'BBC Radio 5 Live', region: 'UK-NATIONAL', feedTierId: 'RADIO_ONLY', boothId: 'BOOTH-02', bitrateMbps: 2 },
  ],
};
