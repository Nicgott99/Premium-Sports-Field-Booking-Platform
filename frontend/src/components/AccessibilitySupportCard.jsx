import { useState, useMemo } from 'react';
import {
  Accessibility,
  Headphones,
  Users,
  CheckCircle2,
  Plus,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import PropTypes from 'prop-types';

// ---------------------------------------------------------------------------
// Constants mirroring venueAccessibilitySupportEngine
// ---------------------------------------------------------------------------

const ACCESS_ZONES = {
  WHEELCHAIR_PLATFORM:  { id: 'WHEELCHAIR_PLATFORM',  label: 'Elevated Wheelchair Platform' },
  AMBULANT_EASY_ACCESS: { id: 'AMBULANT_EASY_ACCESS', label: 'Easy-Access Step-Free Seat' },
  SENSORY_ROOM:         { id: 'SENSORY_ROOM',         label: 'Quiet Sensory Viewing Room' },
};

const ASSISTIVE_DEVICES = {
  ADC_HEADSET:  { id: 'ADC_HEADSET',  label: 'Audio-Descriptive Commentary Headset' },
  HEARING_LOOP: { id: 'HEARING_LOOP', label: 'Induction Hearing Loop Receiver' },
  SENSORY_KIT:  { id: 'SENSORY_KIT',  label: 'Noise-Cancelling Sensory Kit' },
};

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function AccessibilitySupportCard({ eventId, eventTitle, initialBays, initialDevices }) {
  const [bays, setBays] = useState(() => initialBays);
  const [devices, setDevices] = useState(() => initialDevices);
  const [bookings, setBookings] = useState([
    { bookingId: 'ACC-0001', supporterName: 'Amina Rahman', zoneId: 'WHEELCHAIR_PLATFORM', companionIncluded: true },
  ]);
  const [loans, setLoans] = useState([
    { loanId: 'DEV-0001', deviceId: 'ADC_HEADSET', supporterName: 'Amina Rahman', returned: false },
  ]);

  const [activeTab, setActiveTab] = useState('bays');
  const [supporterName, setSupporterName] = useState('');
  const [selectedZone, setSelectedZone] = useState('WHEELCHAIR_PLATFORM');
  const [companionRequired, setCompanionRequired] = useState(true);
  const [deviceHolder, setDeviceHolder] = useState('');
  const [selectedDevice, setSelectedDevice] = useState('ADC_HEADSET');
  const [notice, setNotice] = useState(null);

  const stats = useMemo(() => {
    const totalBays = Object.values(bays).reduce((s, b) => s + b.total, 0);
    const occupiedBays = Object.values(bays).reduce((s, b) => s + b.occupied, 0);
    const utilizationPct = totalBays > 0 ? ((occupiedBays / totalBays) * 100).toFixed(1) : '0.0';
    const companionPasses = bookings.filter((b) => b.companionIncluded).length;
    const activeLoans = loans.filter((l) => !l.returned).length;
    return { totalBays, occupiedBays, utilizationPct, companionPasses, activeLoans };
  }, [bays, bookings, loans]);

  const handleBookBay = (e) => {
    e.preventDefault();
    if (!supporterName.trim()) return;
    const pool = bays[selectedZone];
    if (pool.occupied >= pool.total) {
      setNotice(`No remaining capacity in ${ACCESS_ZONES[selectedZone].label}.`);
      return;
    }

    const bookingId = `ACC-${String(bookings.length + 1).padStart(4, '0')}`;
    setBays((prev) => ({
      ...prev,
      [selectedZone]: { ...prev[selectedZone], occupied: prev[selectedZone].occupied + 1 },
    }));
    setBookings((prev) => [
      { bookingId, supporterName: supporterName.trim(), zoneId: selectedZone, companionIncluded: companionRequired },
      ...prev,
    ]);
    setSupporterName('');
    setNotice(`Reserved ${bookingId} (${ACCESS_ZONES[selectedZone].label}).`);
  };

  const handleIssueDevice = (e) => {
    e.preventDefault();
    if (!deviceHolder.trim()) return;
    const pool = devices[selectedDevice];
    if (pool.issued >= pool.total) {
      setNotice(`All ${ASSISTIVE_DEVICES[selectedDevice].label} units are currently issued.`);
      return;
    }

    const loanId = `DEV-${String(loans.length + 1).padStart(4, '0')}`;
    setDevices((prev) => ({
      ...prev,
      [selectedDevice]: { ...prev[selectedDevice], issued: prev[selectedDevice].issued + 1 },
    }));
    setLoans((prev) => [
      { loanId, deviceId: selectedDevice, supporterName: deviceHolder.trim(), returned: false },
      ...prev,
    ]);
    setDeviceHolder('');
    setNotice(`Issued ${loanId} (${ASSISTIVE_DEVICES[selectedDevice].label}).`);
  };

  const handleReturnDevice = (loanId) => {
    const target = loans.find((l) => l.loanId === loanId);
    if (!target || target.returned) return;

    setLoans((prev) => prev.map((l) => (l.loanId === loanId ? { ...l, returned: true } : l)));
    setDevices((prev) => ({
      ...prev,
      [target.deviceId]: { ...prev[target.deviceId], issued: Math.max(0, prev[target.deviceId].issued - 1) },
    }));
    setNotice(`Returned assistive device ${loanId}.`);
  };

  const tabs = [
    { id: 'bays',    label: 'Accessible Bays',   icon: Accessibility },
    { id: 'devices', label: 'Assistive Devices', icon: Headphones },
  ];

  return (
    <div className="bg-slate-950/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-900 via-slate-900 to-sky-950/30">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-300">
            <Accessibility className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold tracking-tight text-white">Accessibility &amp; Inclusion</h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> CAFE / UEFA
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {eventTitle} · <span className="font-mono text-slate-300">{eventId}</span>
            </p>
          </div>
        </div>

        <span className="px-3 py-1 rounded-xl text-xs font-bold border bg-sky-500/15 text-sky-300 border-sky-500/30">
          {stats.utilizationPct}% BAY UTILIZATION
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/40">
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400">Bays Occupied</div>
          <div className="text-lg font-bold text-white mt-0.5">
            {stats.occupiedBays} <span className="text-xs font-normal text-slate-500">/ {stats.totalBays}</span>
          </div>
        </div>
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-sky-400" /> Companion Passes
          </div>
          <div className="text-lg font-bold text-sky-300 mt-0.5">{stats.companionPasses}</div>
        </div>
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Headphones className="w-3.5 h-3.5 text-cyan-400" /> Active Loans
          </div>
          <div className="text-lg font-bold text-cyan-300 mt-0.5">{stats.activeLoans}</div>
        </div>
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400">Sensory Slots</div>
          <div className="text-lg font-bold text-emerald-300 mt-0.5">
            {bays.SENSORY_ROOM.total - bays.SENSORY_ROOM.occupied} free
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
                  ? 'bg-sky-600 text-white'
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
          <div className="flex items-center justify-between rounded-xl border border-sky-700/40 bg-sky-950/30 px-3 py-2 text-xs text-sky-300">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="p-5">
        {activeTab === 'bays' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleBookBay} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3 text-xs h-fit">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-sky-400" />
                <h4 className="text-sm font-bold text-white">Reserve Accessible Bay</h4>
              </div>
              <input
                type="text"
                placeholder="Supporter full name"
                value={supporterName}
                onChange={(e) => setSupporterName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
                required
              />
              <select
                value={selectedZone}
                onChange={(e) => setSelectedZone(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
              >
                {Object.values(ACCESS_ZONES).map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.label} ({bays[z.id].total - bays[z.id].occupied} available)
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={companionRequired}
                  onChange={(e) => setCompanionRequired(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-sky-500"
                />
                Include complimentary companion pass
              </label>
              <button
                type="submit"
                className="w-full py-2 rounded-xl font-bold bg-sky-600 hover:bg-sky-500 text-white transition-colors"
              >
                Confirm Accessible Booking
              </button>
            </form>

            <div className="space-y-2.5 text-xs">
              {bookings.map((b) => (
                <div key={b.bookingId} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
                  <div>
                    <span className="font-mono font-bold text-sky-300">{b.bookingId}</span>
                    <span className="font-semibold text-white ml-2">{b.supporterName}</span>
                    <div className="text-slate-400 mt-0.5">{ACCESS_ZONES[b.zoneId]?.label}</div>
                  </div>
                  {b.companionIncluded && (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-semibold">
                      + Companion
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'devices' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleIssueDevice} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3 text-xs h-fit">
              <h4 className="text-sm font-bold text-white">Issue Assistive Device</h4>
              <input
                type="text"
                placeholder="Supporter name"
                value={deviceHolder}
                onChange={(e) => setDeviceHolder(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
                required
              />
              <select
                value={selectedDevice}
                onChange={(e) => setSelectedDevice(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
              >
                {Object.values(ASSISTIVE_DEVICES).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label} ({devices[d.id].total - devices[d.id].issued} free)
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="w-full py-2 rounded-xl font-bold bg-sky-600 hover:bg-sky-500 text-white transition-colors"
              >
                Issue Device
              </button>
            </form>

            <div className="space-y-2.5 text-xs">
              {loans.map((loan) => (
                <div key={loan.loanId} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
                  <div>
                    <span className="font-mono font-bold text-cyan-300">{loan.loanId}</span>
                    <span className="font-semibold text-white ml-2">{loan.supporterName}</span>
                    <div className="text-slate-400 mt-0.5">{ASSISTIVE_DEVICES[loan.deviceId]?.label}</div>
                  </div>
                  {loan.returned ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Returned
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleReturnDevice(loan.loanId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                    >
                      <RotateCcw className="w-3 h-3" /> Return
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

AccessibilitySupportCard.propTypes = {
  eventId:        PropTypes.string,
  eventTitle:     PropTypes.string,
  initialBays:    PropTypes.object.isRequired,
  initialDevices: PropTypes.object.isRequired,
};

AccessibilitySupportCard.defaultProps = {
  eventId:    'EVT-DEC27',
  eventTitle: 'Premier Cup — Accessible Matchday Operations',
  initialBays: {
    WHEELCHAIR_PLATFORM:  { total: 40, occupied: 1 },
    AMBULANT_EASY_ACCESS: { total: 60, occupied: 0 },
    SENSORY_ROOM:         { total: 8,  occupied: 0 },
  },
  initialDevices: {
    ADC_HEADSET:  { total: 50, issued: 1 },
    HEARING_LOOP: { total: 30, issued: 0 },
    SENSORY_KIT:  { total: 25, issued: 0 },
  },
};
