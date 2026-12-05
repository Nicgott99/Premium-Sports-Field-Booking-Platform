import { useState, useMemo } from 'react';
import {
  Crown,
  Users,
  UtensilsCrossed,
  CheckCircle2,
  Plus,
  CreditCard,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import PropTypes from 'prop-types';

// ---------------------------------------------------------------------------
// Constants mirroring venueVIPHospitalityEngine
// ---------------------------------------------------------------------------

const SUITE_TIERS = {
  ROYAL_BOX:        { id: 'ROYAL_BOX',        label: 'Royal Box',        maxCapacity: 20, basePriceGBP: 4500 },
  EXECUTIVE_SUITE:  { id: 'EXECUTIVE_SUITE',  label: 'Executive Suite',  maxCapacity: 12, basePriceGBP: 2400 },
  PITCHSIDE_LOUNGE: { id: 'PITCHSIDE_LOUNGE', label: 'Pitchside Lounge', maxCapacity: 16, basePriceGBP: 3100 },
  PLATINUM_CLUB:    { id: 'PLATINUM_CLUB',    label: 'Platinum Club',    maxCapacity: 8,  basePriceGBP: 1500 },
};

const HOSPITALITY_PACKAGES = {
  CHAMPAGNE_RECEPTION: { id: 'CHAMPAGNE_RECEPTION', label: 'Champagne Reception', pricePerGuestGBP: 65 },
  THREE_COURSE_DINING: { id: 'THREE_COURSE_DINING', label: 'Three-Course Dining', pricePerGuestGBP: 120 },
  HALF_TIME_CANAPES:   { id: 'HALF_TIME_CANAPES',   label: 'Half-Time Canapes',   pricePerGuestGBP: 45 },
  CHAUFFEUR_TRANSFER:  { id: 'CHAUFFEUR_TRANSFER',  label: 'Chauffeur Transfer',  pricePerGuestGBP: 95 },
};

const DIETARY_TAGS = ['HALAL', 'VEGAN', 'VEGETARIAN', 'GLUTEN_FREE', 'NUT_FREE', 'DAIRY_FREE'];
const SERVICE_CHARGE_RATE = 0.125;

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function VIPHospitalityCard({ eventId, eventTitle, initialSuites }) {
  const [suites, setSuites] = useState(() => initialSuites);
  const [bookings, setBookings] = useState(() => ({
    'VIP-0001': {
      bookingId: 'VIP-0001',
      suiteId: 'ROYAL-01',
      tierId: 'ROYAL_BOX',
      host: { name: 'Elena Vance', company: 'Vance Capital', email: 'elena@vance.co.uk' },
      guestCount: 8,
      packageIds: ['CHAMPAGNE_RECEPTION', 'THREE_COURSE_DINING'],
      guests: [
        { passCode: 'VIP-0001-G01', name: 'Elena Vance', dietary: ['GLUTEN_FREE'], checkedIn: true },
        { passCode: 'VIP-0001-G02', name: 'Tariq Khan', dietary: ['HALAL'], checkedIn: false },
      ],
      cateringTotalGBP: 180,
      totalGBP: 6727.5,
    },
  }));
  const [bookingSeq, setBookingSeq] = useState(2);
  const [activeTab, setActiveTab] = useState('suites');
  const [notice, setNotice] = useState(null);

  // Booking form state
  const availableSuites = useMemo(() => suites.filter((s) => !s.booked), [suites]);
  const [selectedSuiteId, setSelectedSuiteId] = useState(() => availableSuites[0]?.suiteId ?? '');
  const [hostName, setHostName] = useState('');
  const [hostCompany, setHostCompany] = useState('');
  const [guestCount, setGuestCount] = useState(6);
  const [selectedPackages, setSelectedPackages] = useState(['CHAMPAGNE_RECEPTION']);

  // Guest registration state
  const bookingList = useMemo(() => Object.values(bookings), [bookings]);
  const [activeBookingId, setActiveBookingId] = useState('VIP-0001');
  const [guestName, setGuestName] = useState('');
  const [guestDietary, setGuestDietary] = useState([]);

  // Catering form state
  const [cateringItem, setCateringItem] = useState('Vintage Espresso & Petit Fours');
  const [cateringQty, setCateringQty] = useState(4);
  const [cateringPrice, setCateringPrice] = useState(18);

  const stats = useMemo(() => {
    const bookedCount = suites.filter((s) => s.booked).length;
    const occupancyPct = suites.length > 0 ? ((bookedCount / suites.length) * 100).toFixed(1) : '0.0';
    let registeredGuests = 0;
    let checkedInGuests = 0;
    let totalRevenueGBP = 0;
    const dietaryCounts = {};

    bookingList.forEach((b) => {
      totalRevenueGBP += b.totalGBP + b.cateringTotalGBP;
      registeredGuests += b.guests.length;
      b.guests.forEach((g) => {
        if (g.checkedIn) checkedInGuests += 1;
        g.dietary.forEach((tag) => {
          dietaryCounts[tag] = (dietaryCounts[tag] || 0) + 1;
        });
      });
    });

    return {
      bookedCount,
      occupancyPct,
      registeredGuests,
      checkedInGuests,
      totalRevenueGBP: parseFloat(totalRevenueGBP.toFixed(2)),
      dietaryCounts,
    };
  }, [suites, bookingList]);

  const activeSuiteMeta = useMemo(() => {
    const suite = suites.find((s) => s.suiteId === selectedSuiteId);
    return suite ? SUITE_TIERS[suite.tierId] : SUITE_TIERS.EXECUTIVE_SUITE;
  }, [suites, selectedSuiteId]);

  const livePricing = useMemo(() => {
    const pkgPerGuest = selectedPackages.reduce(
      (sum, id) => sum + (HOSPITALITY_PACKAGES[id]?.pricePerGuestGBP ?? 0),
      0,
    );
    const packagesSubtotal = parseFloat((pkgPerGuest * guestCount).toFixed(2));
    const subtotal = activeSuiteMeta.basePriceGBP + packagesSubtotal;
    const serviceCharge = parseFloat((subtotal * SERVICE_CHARGE_RATE).toFixed(2));
    const totalGBP = parseFloat((subtotal + serviceCharge).toFixed(2));
    return { base: activeSuiteMeta.basePriceGBP, packagesSubtotal, serviceCharge, totalGBP };
  }, [activeSuiteMeta, selectedPackages, guestCount]);

  const togglePackage = (pkgId) => {
    setSelectedPackages((prev) => (
      prev.includes(pkgId) ? prev.filter((id) => id !== pkgId) : [...prev, pkgId]
    ));
  };

  const toggleDietary = (tag) => {
    setGuestDietary((prev) => (
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    ));
  };

  const handleBookSuite = (e) => {
    e.preventDefault();
    if (!selectedSuiteId || !hostName.trim()) return;

    const newBookingId = `VIP-${String(bookingSeq).padStart(4, '0')}`;
    const targetSuite = suites.find((s) => s.suiteId === selectedSuiteId);
    if (!targetSuite || targetSuite.booked) return;

    setSuites((prev) => prev.map((s) => (
      s.suiteId === selectedSuiteId ? { ...s, booked: true, bookingId: newBookingId } : s
    )));

    setBookings((prev) => ({
      ...prev,
      [newBookingId]: {
        bookingId: newBookingId,
        suiteId: selectedSuiteId,
        tierId: targetSuite.tierId,
        host: { name: hostName.trim(), company: hostCompany.trim() || 'Private Host', email: '' },
        guestCount,
        packageIds: [...selectedPackages],
        guests: [],
        cateringTotalGBP: 0,
        totalGBP: livePricing.totalGBP,
      },
    }));

    const nextAvail = suites.find((s) => !s.booked && s.suiteId !== selectedSuiteId);
    setSelectedSuiteId(nextAvail?.suiteId ?? '');
    setBookingSeq((prev) => prev + 1);
    setActiveBookingId(newBookingId);
    setHostName('');
    setHostCompany('');
    setNotice(`Booked ${selectedSuiteId} (${newBookingId}) — £${livePricing.totalGBP.toFixed(2)} GBP.`);
  };

  const handleRegisterGuest = (e) => {
    e.preventDefault();
    const booking = bookings[activeBookingId];
    if (!booking || !guestName.trim()) return;
    if (booking.guests.length >= booking.guestCount) {
      setNotice(`Guest list full (${booking.guestCount}) for ${activeBookingId}.`);
      return;
    }

    const passCode = `${activeBookingId}-G${String(booking.guests.length + 1).padStart(2, '0')}`;
    const newGuest = {
      passCode,
      name: guestName.trim(),
      dietary: [...guestDietary],
      checkedIn: false,
    };

    setBookings((prev) => ({
      ...prev,
      [activeBookingId]: {
        ...prev[activeBookingId],
        guests: [...prev[activeBookingId].guests, newGuest],
      },
    }));

    setGuestName('');
    setGuestDietary([]);
    setNotice(`Registered ${newGuest.name} (${passCode}) to ${booking.suiteId}.`);
  };

  const handleCheckInGuest = (bookingId, passCode) => {
    setBookings((prev) => ({
      ...prev,
      [bookingId]: {
        ...prev[bookingId],
        guests: prev[bookingId].guests.map((g) => (
          g.passCode === passCode ? { ...g, checkedIn: true } : g
        )),
      },
    }));
    setNotice(`Checked in VIP pass ${passCode} at lounge reception.`);
  };

  const handleAddCatering = (e) => {
    e.preventDefault();
    if (!bookings[activeBookingId] || !cateringItem.trim()) return;
    const orderTotal = parseFloat((cateringQty * cateringPrice).toFixed(2));

    setBookings((prev) => ({
      ...prev,
      [activeBookingId]: {
        ...prev[activeBookingId],
        cateringTotalGBP: parseFloat((prev[activeBookingId].cateringTotalGBP + orderTotal).toFixed(2)),
      },
    }));

    setNotice(`Added ${cateringQty}× ${cateringItem.trim()} (£${orderTotal.toFixed(2)}) to ${activeBookingId}.`);
  };

  const tabs = [
    { id: 'suites',   label: 'Suites & Booking',        icon: Crown },
    { id: 'guests',   label: 'Guest Passes & Check-In', icon: Users },
    { id: 'catering', label: 'Catering & Report',       icon: UtensilsCrossed },
  ];

  const activeBooking = bookings[activeBookingId];

  return (
    <div className="bg-slate-950/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/30">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300">
            <Crown className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold tracking-tight text-white">VIP Hospitality &amp; Suites</h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> Executive Concierge
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {eventTitle} · <span className="font-mono text-slate-300">{eventId}</span>
            </p>
          </div>
        </div>

        <span className="px-3 py-1 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-700 text-slate-200">
          Suite Occupancy: <strong className="text-amber-300">{stats.occupancyPct}%</strong>
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/40">
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Crown className="w-3.5 h-3.5 text-amber-400" /> Suites Booked
          </div>
          <div className="text-lg font-bold text-white mt-0.5">
            {stats.bookedCount} <span className="text-xs font-normal text-slate-500">/ {suites.length}</span>
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-blue-400" /> Registered VIPs
          </div>
          <div className="text-lg font-bold text-blue-300 mt-0.5">{stats.registeredGuests}</div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Lounge Check-Ins
          </div>
          <div className="text-lg font-bold text-emerald-300 mt-0.5">{stats.checkedInGuests}</div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <CreditCard className="w-3.5 h-3.5 text-amber-400" /> Hospitality Revenue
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
                  ? 'bg-amber-600 text-white'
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
          <div className="flex items-center justify-between rounded-xl border border-amber-700/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-300">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="p-5">
        {activeTab === 'suites' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 h-fit">
              {suites.map((suite) => {
                const tier = SUITE_TIERS[suite.tierId];
                return (
                  <div
                    key={suite.suiteId}
                    className={`rounded-xl border p-3.5 ${
                      suite.booked
                        ? 'bg-slate-900/40 border-slate-800 opacity-85'
                        : 'bg-slate-900/75 border-slate-700/80'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-mono text-xs font-bold text-amber-300">{suite.suiteId}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                          suite.booked
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        {suite.booked ? `Booked (${suite.bookingId})` : 'Available'}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-white">{tier.label}</div>
                    <div className="text-xs text-slate-400 mt-1">
                      Max {tier.maxCapacity} guests · Concierge: {suite.concierge}
                    </div>
                    <div className="text-sm font-bold text-emerald-300 mt-2">
                      £{tier.basePriceGBP.toLocaleString()} <span className="text-[11px] font-normal text-slate-500">base</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Book Suite Form */}
            <form onSubmit={handleBookSuite} className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3 h-fit">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-amber-400" />
                <h4 className="text-sm font-bold text-white">Reserve VIP Suite</h4>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Available Suite</label>
                <select
                  value={selectedSuiteId}
                  onChange={(e) => setSelectedSuiteId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                >
                  {availableSuites.length === 0 ? (
                    <option value="">All suites booked</option>
                  ) : (
                    availableSuites.map((s) => (
                      <option key={s.suiteId} value={s.suiteId}>
                        {s.suiteId} — {SUITE_TIERS[s.tierId].label}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Host Name</label>
                  <input
                    type="text"
                    placeholder="Host full name"
                    value={hostName}
                    onChange={(e) => setHostName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Guests (max {activeSuiteMeta.maxCapacity})</label>
                  <input
                    type="number"
                    min={1}
                    max={activeSuiteMeta.maxCapacity}
                    value={guestCount}
                    onChange={(e) => setGuestCount(Math.max(1, Math.min(activeSuiteMeta.maxCapacity, Number(e.target.value) || 1)))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Company / Organization</label>
                <input
                  type="text"
                  placeholder="Optional company"
                  value={hostCompany}
                  onChange={(e) => setHostCompany(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-400" /> Per-Guest Packages
                </label>
                <div className="space-y-1.5">
                  {Object.values(HOSPITALITY_PACKAGES).map((pkg) => (
                    <label key={pkg.id} className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectedPackages.includes(pkg.id)}
                          onChange={() => togglePackage(pkg.id)}
                          className="rounded border-slate-700 bg-slate-950 text-amber-500"
                        />
                        {pkg.label}
                      </span>
                      <span className="text-slate-400">£{pkg.pricePerGuestGBP}/pp</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="rounded-lg bg-slate-950 border border-slate-800 p-2.5 space-y-1 text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>Suite + Packages</span>
                  <span>£{(livePricing.base + livePricing.packagesSubtotal).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Service Charge (12.5%)</span>
                  <span>£{livePricing.serviceCharge.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-amber-300 pt-1 border-t border-slate-800">
                  <span>Total</span>
                  <span>£{livePricing.totalGBP.toFixed(2)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={availableSuites.length === 0}
                className="w-full py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white disabled:opacity-40 transition-colors"
              >
                Confirm Suite Reservation
              </button>
            </form>
          </div>
        )}

        {activeTab === 'guests' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs text-slate-400">Active Booking:</label>
              <select
                value={activeBookingId}
                onChange={(e) => setActiveBookingId(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
              >
                {bookingList.map((b) => (
                  <option key={b.bookingId} value={b.bookingId}>
                    {b.bookingId} · {b.suiteId} ({b.host.name})
                  </option>
                ))}
              </select>
            </div>

            {activeBooking && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <form onSubmit={handleRegisterGuest} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3 h-fit">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5" /> Register VIP Guest ({activeBooking.guests.length}/{activeBooking.guestCount})
                  </h4>
                  <input
                    type="text"
                    placeholder="Guest full name"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                    required
                  />
                  <div>
                    <span className="block text-[11px] text-slate-400 mb-1.5">Dietary Requirements</span>
                    <div className="flex flex-wrap gap-1.5">
                      {DIETARY_TAGS.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleDietary(tag)}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors ${
                            guestDietary.includes(tag)
                              ? 'bg-emerald-600/25 border-emerald-500/50 text-emerald-300'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white transition-colors"
                  >
                    Issue VIP Pass
                  </button>
                </form>

                <div className="lg:col-span-2 space-y-2">
                  {activeBooking.guests.map((guest) => (
                    <div
                      key={guest.passCode}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono font-bold text-amber-300">{guest.passCode}</span>
                        <span className="font-semibold text-white">{guest.name}</span>
                        {guest.dietary.map((tag) => (
                          <span key={tag} className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                            {tag}
                          </span>
                        ))}
                      </div>
                      {guest.checkedIn ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Checked In
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleCheckInGuest(activeBooking.bookingId, guest.passCode)}
                          className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold transition-colors"
                        >
                          Check In
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'catering' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleAddCatering} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <UtensilsCrossed className="w-3.5 h-3.5" /> In-Suite Catering Order
              </h4>
              <select
                value={activeBookingId}
                onChange={(e) => setActiveBookingId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
              >
                {bookingList.map((b) => (
                  <option key={b.bookingId} value={b.bookingId}>
                    {b.bookingId} · {b.suiteId}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={cateringItem}
                onChange={(e) => setCateringItem(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  value={cateringQty}
                  onChange={(e) => setCateringQty(Math.max(1, Number(e.target.value) || 1))}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                />
                <input
                  type="number"
                  min={1}
                  value={cateringPrice}
                  onChange={(e) => setCateringPrice(Math.max(1, Number(e.target.value) || 1))}
                  className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white transition-colors"
              >
                Add to Suite Tab (£{(cateringQty * cateringPrice).toFixed(2)})
              </button>
            </form>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Dietary Compliance &amp; Revenue Summary
              </h4>
              <div className="flex flex-wrap gap-2">
                {Object.entries(stats.dietaryCounts).length === 0 ? (
                  <span className="text-xs text-slate-500">No dietary flags logged yet.</span>
                ) : (
                  Object.entries(stats.dietaryCounts).map(([tag, count]) => (
                    <span key={tag} className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs font-semibold text-emerald-300">
                      {tag}: {count}
                    </span>
                  ))
                )}
              </div>
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 flex items-center justify-between text-xs">
                <span className="text-slate-400">Combined Suite + Catering Revenue</span>
                <span className="text-base font-bold text-amber-300">£{stats.totalRevenueGBP.toLocaleString()} GBP</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

VIPHospitalityCard.propTypes = {
  eventId:       PropTypes.string,
  eventTitle:    PropTypes.string,
  initialSuites: PropTypes.arrayOf(
    PropTypes.shape({
      suiteId:   PropTypes.string.isRequired,
      tierId:    PropTypes.string.isRequired,
      concierge: PropTypes.string.isRequired,
      booked:    PropTypes.bool.isRequired,
      bookingId: PropTypes.string,
    }),
  ),
};

VIPHospitalityCard.defaultProps = {
  eventId:    'EVT-2026-DEC06',
  eventTitle: 'Premier Cup Semi-Final — Executive Hospitality',
  initialSuites: [
    { suiteId: 'ROYAL-01', tierId: 'ROYAL_BOX',        concierge: 'Amara',  booked: true,  bookingId: 'VIP-0001' },
    { suiteId: 'SUITE-101', tierId: 'EXECUTIVE_SUITE', concierge: 'Liam',   booked: false, bookingId: null },
    { suiteId: 'PITCH-01', tierId: 'PITCHSIDE_LOUNGE', concierge: 'Sofia',  booked: false, bookingId: null },
    { suiteId: 'CLUB-04',  tierId: 'PLATINUM_CLUB',    concierge: 'Marcus', booked: false, bookingId: null },
  ],
};
