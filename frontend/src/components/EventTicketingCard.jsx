import { useState, useMemo } from 'react';
import {
  Ticket,
  QrCode,
  CreditCard,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowLeftRight,
  RotateCcw,
  BarChart3,
  Users,
  Plus,
  Search,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import PropTypes from 'prop-types';

// ---------------------------------------------------------------------------
// Constants mirroring venueEventTicketingEngine
// ---------------------------------------------------------------------------

const TICKET_TIERS = {
  GENERAL:   { id: 'GENERAL',   label: 'General Admission',  basePrice: 15,  maxPerOrder: 10, transferable: true,  accent: 'sky' },
  EARLYBIRD: { id: 'EARLYBIRD', label: 'Early Bird',         basePrice: 10,  maxPerOrder: 10, transferable: true,  accent: 'emerald' },
  STUDENT:   { id: 'STUDENT',   label: 'Student Concession', basePrice: 8,   maxPerOrder: 4,  transferable: false, accent: 'cyan' },
  FAMILY:    { id: 'FAMILY',    label: 'Family Pack (4)',    basePrice: 40,  maxPerOrder: 2,  transferable: false, accent: 'teal' },
  PREMIUM:   { id: 'PREMIUM',   label: 'Premium Stand',      basePrice: 50,  maxPerOrder: 6,  transferable: true,  accent: 'indigo' },
  VIP:       { id: 'VIP',       label: 'VIP Hospitality',    basePrice: 150, maxPerOrder: 2,  transferable: false, accent: 'amber' },
  CORPORATE: { id: 'CORPORATE', label: 'Corporate Box',      basePrice: 500, maxPerOrder: 1,  transferable: false, accent: 'purple' },
  PRESS:     { id: 'PRESS',     label: 'Press/Media',        basePrice: 0,   maxPerOrder: 1,  transferable: false, accent: 'slate' },
};

const TICKET_STATUS = {
  AVAILABLE:   'AVAILABLE',
  SOLD:        'SOLD',
  CHECKED_IN:  'CHECKED_IN',
  CANCELLED:   'CANCELLED',
  TRANSFERRED: 'TRANSFERRED',
  REFUNDED:    'REFUNDED',
};

const STAND_ZONES = ['North', 'South', 'East', 'West', 'VIP_Box', 'Press_Gallery', 'Family_Section'];
const GATE_OPTIONS = ['Gate-A', 'Gate-B', 'VIP-North', 'Media-Gate'];

// ---------------------------------------------------------------------------
// Pure Helpers
// ---------------------------------------------------------------------------

function generateBarcode(eventId, seatIndex, tier) {
  const base = `${eventId}-${tier}-${seatIndex}`;
  let hash = 0;
  for (let i = 0; i < base.length; i += 1) {
    hash = (Math.imul(31, hash) + base.charCodeAt(i)) | 0;
  }
  const hex = Math.abs(hash).toString(16).toUpperCase().padStart(8, '0');
  const suffix = seatIndex.toString(36).toUpperCase().padStart(4, '0');
  return `${hex}${suffix}`.slice(0, 12);
}

function calculateTicketPrice(tierId, surgeFactor = 1.0, serviceFeeRate = 0.05) {
  const tier = TICKET_TIERS[tierId] ?? TICKET_TIERS.GENERAL;
  const net = parseFloat((tier.basePrice * surgeFactor).toFixed(2));
  const serviceFee = parseFloat((net * serviceFeeRate).toFixed(2));
  const total = parseFloat((net + serviceFee).toFixed(2));
  return { tierId, net, serviceFee, total };
}

function validateBarcodeFormat(barcode) {
  return typeof barcode === 'string' && /^[0-9A-Z]{12}$/.test(barcode);
}

function buildInitialSeats(eventId, allotments) {
  const seats = {};
  const tiers = {};
  let runningIndex = 0;
  let totalCapacity = 0;

  Object.entries(allotments).forEach(([tierId, count]) => {
    if (!TICKET_TIERS[tierId]) return;
    tiers[tierId] = { tierId, total: count, available: count, sold: 0 };
    totalCapacity += count;

    for (let i = 0; i < count; i += 1) {
      const barcode = generateBarcode(eventId, runningIndex, tierId);
      seats[barcode] = {
        barcode,
        tierId,
        zone: STAND_ZONES[i % STAND_ZONES.length],
        row: Math.floor(i / 20) + 1,
        seat: (i % 20) + 1,
        status: TICKET_STATUS.AVAILABLE,
        orderId: null,
        checkedInAt: null,
        gateId: null,
      };
      runningIndex += 1;
    }
  });

  return { seats, tiers, totalCapacity };
}

function seedDemoState(eventId, allotments, initialOrders) {
  const { seats, tiers, totalCapacity } = buildInitialSeats(eventId, allotments);
  const orders = {};
  let soldCount = 0;
  let checkedInCount = 0;
  let revenue = 0;

  initialOrders.forEach((seed, idx) => {
    const tierInfo = tiers[seed.tierId];
    if (!tierInfo || tierInfo.available < seed.quantity) return;

    const pricing = calculateTicketPrice(seed.tierId, seed.surgeFactor ?? 1.0);
    const orderTotal = parseFloat((pricing.total * seed.quantity).toFixed(2));
    const orderId = seed.orderId ?? `ORD-${String(idx + 1).padStart(6, '0')}`;
    const allocated = [];

    Object.values(seats).forEach((seat) => {
      if (allocated.length < seed.quantity && seat.tierId === seed.tierId && seat.status === TICKET_STATUS.AVAILABLE) {
        const shouldCheckIn = Boolean(seed.autoCheckIn && allocated.length === 0);
        seat.status = shouldCheckIn ? TICKET_STATUS.CHECKED_IN : TICKET_STATUS.SOLD;
        seat.orderId = orderId;
        if (shouldCheckIn) {
          seat.checkedInAt = new Date(Date.now() - 25 * 60 * 1000).toISOString();
          seat.gateId = 'Gate-A';
          checkedInCount += 1;
        }
        allocated.push(seat.barcode);
      }
    });

    tierInfo.available -= allocated.length;
    tierInfo.sold += allocated.length;
    soldCount += allocated.length;
    revenue = parseFloat((revenue + orderTotal).toFixed(2));

    orders[orderId] = {
      orderId,
      tierId: seed.tierId,
      quantity: allocated.length,
      barcodes: allocated,
      buyer: { ...seed.buyer },
      pricing: { ...pricing, quantity: allocated.length, orderTotal },
      status: TICKET_STATUS.SOLD,
      placedAt: seed.placedAt ?? new Date().toISOString(),
      transferHistory: [],
    };
  });

  return {
    eventId,
    totalCapacity,
    soldCount,
    checkedInCount,
    revenue,
    tiers,
    seats,
    orders,
    orderSeq: initialOrders.length + 1,
  };
}

function getTierBadgeStyle(accent) {
  const map = {
    sky:     'bg-sky-500/15 text-sky-300 border-sky-500/30',
    emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    cyan:    'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    teal:    'bg-teal-500/15 text-teal-300 border-teal-500/30',
    indigo:  'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    amber:   'bg-amber-500/15 text-amber-300 border-amber-500/30',
    purple:  'bg-purple-500/15 text-purple-300 border-purple-500/30',
    slate:   'bg-slate-500/15 text-slate-300 border-slate-500/30',
  };
  return map[accent] ?? map.sky;
}

function getOrderStatusStyle(status) {
  const map = {
    SOLD:        'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    TRANSFERRED: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    REFUNDED:    'bg-rose-500/15 text-rose-300 border-rose-500/30',
    CANCELLED:   'bg-red-500/15 text-red-300 border-red-500/30',
  };
  return map[status] ?? map.SOLD;
}

function getFeedbackClasses(type) {
  if (type === 'success') return 'bg-emerald-900/25 border-emerald-700/40 text-emerald-300';
  if (type === 'warning') return 'bg-amber-900/25 border-amber-700/40 text-amber-300';
  return 'bg-red-900/25 border-red-700/40 text-red-300';
}

// ---------------------------------------------------------------------------
// Subcomponents
// ---------------------------------------------------------------------------

function TierAvailabilityRow({ tierData, onSelectTier, isSelected }) {
  const meta = TICKET_TIERS[tierData.tierId];
  const pricing = calculateTicketPrice(tierData.tierId);
  const pctSold = tierData.total > 0 ? Math.round((tierData.sold / tierData.total) * 100) : 0;
  const soldOut = tierData.available === 0;
  const sellingFast = !soldOut && tierData.available <= Math.ceil(tierData.total * 0.15);

  let statusPill = null;
  if (soldOut) {
    statusPill = (
      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/15 text-red-300 border border-red-500/30">
        Sold Out
      </span>
    );
  } else if (sellingFast) {
    statusPill = (
      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
        Selling Fast
      </span>
    );
  }

  return (
    <div
      className={`rounded-xl border p-3 transition-colors ${
        isSelected
          ? 'bg-slate-800/80 border-blue-500/50'
          : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <span className={`px-2 py-0.5 rounded-md text-xs font-semibold border ${getTierBadgeStyle(meta.accent)}`}>
            {meta.label}
          </span>
          {meta.transferable ? (
            <span className="text-[11px] text-slate-400">Transferable</span>
          ) : (
            <span className="text-[11px] text-slate-500">Non-transferable</span>
          )}
          {statusPill}
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="text-sm font-bold text-slate-100">£{pricing.total.toFixed(2)}</span>
            <span className="text-[11px] text-slate-500 ml-1">incl. fee</span>
          </div>
          <button
            type="button"
            disabled={soldOut}
            onClick={() => onSelectTier(tierData.tierId)}
            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-600/20 text-blue-300 border border-blue-500/30 hover:bg-blue-600/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Select
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
        <span>{tierData.available} remaining of {tierData.total}</span>
        <span className="font-medium text-slate-300">{pctSold}% sold</span>
      </div>
      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-blue-500 to-emerald-400 rounded-full transition-all"
          style={{ width: `${pctSold}%` }}
        />
      </div>
    </div>
  );
}

TierAvailabilityRow.propTypes = {
  tierData: PropTypes.shape({
    tierId:    PropTypes.string.isRequired,
    total:     PropTypes.number.isRequired,
    available: PropTypes.number.isRequired,
    sold:      PropTypes.number.isRequired,
  }).isRequired,
  onSelectTier: PropTypes.func.isRequired,
  isSelected:   PropTypes.bool.isRequired,
};

function OrderRow({ order, seats, onTransfer, onCancel }) {
  const [expanded, setExpanded] = useState(false);
  const [transferMode, setTransferMode] = useState(false);
  const [targetBarcode, setTargetBarcode] = useState(order.barcodes[0] ?? '');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');

  const tierMeta = TICKET_TIERS[order.tierId] ?? TICKET_TIERS.GENERAL;
  const isRefunded = order.status === TICKET_STATUS.REFUNDED || order.status === TICKET_STATUS.CANCELLED;

  const handleTransferSubmit = (e) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) return;
    onTransfer(targetBarcode, { name: newName.trim(), email: newEmail.trim() });
    setNewName('');
    setNewEmail('');
    setTransferMode(false);
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
      <div className="p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-bold text-slate-200">{order.orderId}</span>
          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getOrderStatusStyle(order.status)}`}>
            {order.status}
          </span>
          <span className="text-xs text-slate-400">
            {order.quantity} × {tierMeta.label}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-300 font-medium">{order.buyer.name}</span>
          <span className="text-sm font-bold text-emerald-300">£{order.pricing.orderTotal.toFixed(2)}</span>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
            aria-label="Toggle order details"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-slate-800/80 px-3 py-3 bg-slate-950/40 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>Holder: <strong className="text-slate-200">{order.buyer.name}</strong> ({order.buyer.email})</span>
            <span>Unit: £{order.pricing.total.toFixed(2)} (fee £{order.pricing.serviceFee.toFixed(2)})</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {order.barcodes.map((code) => {
              const seat = seats[code];
              const isChecked = seat?.status === TICKET_STATUS.CHECKED_IN;
              return (
                <div
                  key={code}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-mono flex items-center gap-1.5 ${
                    isChecked
                      ? 'bg-emerald-950/40 border-emerald-700/40 text-emerald-300'
                      : 'bg-slate-900 border-slate-700 text-slate-200'
                  }`}
                >
                  <QrCode className="w-3 h-3" />
                  <span>{code}</span>
                  {seat && (
                    <span className="text-[10px] text-slate-400 font-sans">
                      {seat.zone} R{seat.row}S{seat.seat}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {order.transferHistory.length > 0 && (
            <div className="text-xs text-blue-300/90 bg-blue-950/20 border border-blue-800/30 rounded-lg px-2.5 py-1.5">
              Transferred {order.transferHistory.length} time(s) — latest from{' '}
              {order.transferHistory[order.transferHistory.length - 1].from.name}
            </div>
          )}

          {!isRefunded && (
            <div className="flex flex-wrap items-center gap-2">
              {tierMeta.transferable && (
                <button
                  type="button"
                  onClick={() => setTransferMode((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-600/20 text-blue-300 border border-blue-500/30 hover:bg-blue-600/30 transition-colors"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  Transfer Ticket
                </button>
              )}
              <button
                type="button"
                onClick={() => onCancel(order.orderId)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-600/20 text-rose-300 border border-rose-500/30 hover:bg-rose-600/30 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Cancel &amp; Refund
              </button>
            </div>
          )}

          {transferMode && (
            <form onSubmit={handleTransferSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
              <select
                value={targetBarcode}
                onChange={(e) => setTargetBarcode(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
              >
                {order.barcodes.map((code) => (
                  <option key={code} value={code}>{code}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder="New holder name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                required
              />
              <input
                type="email"
                placeholder="New holder email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                required
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-500 transition-colors"
              >
                Confirm Transfer
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

OrderRow.propTypes = {
  order: PropTypes.shape({
    orderId:         PropTypes.string.isRequired,
    tierId:          PropTypes.string.isRequired,
    quantity:        PropTypes.number.isRequired,
    barcodes:        PropTypes.arrayOf(PropTypes.string).isRequired,
    buyer:           PropTypes.shape({ name: PropTypes.string, email: PropTypes.string }).isRequired,
    pricing:         PropTypes.shape({ total: PropTypes.number, serviceFee: PropTypes.number, orderTotal: PropTypes.number }).isRequired,
    status:          PropTypes.string.isRequired,
    transferHistory: PropTypes.array.isRequired,
  }).isRequired,
  seats:      PropTypes.object.isRequired,
  onTransfer: PropTypes.func.isRequired,
  onCancel:   PropTypes.func.isRequired,
};

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function EventTicketingCard({ eventId, eventTitle, seatAllotments, initialOrders }) {
  const [state, setState] = useState(() => seedDemoState(eventId, seatAllotments, initialOrders));
  const [activeTab, setActiveTab] = useState('inventory');

  // Order form state
  const [selectedTier, setSelectedTier] = useState('GENERAL');
  const [quantity, setQuantity] = useState(2);
  const [surgeFactor, setSurgeFactor] = useState(1.0);
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');

  // Gate check-in state
  const [scanInput, setScanInput] = useState('');
  const [selectedGate, setSelectedGate] = useState('Gate-A');
  const [scanFeedback, setScanFeedback] = useState(null);
  const [orderNotice, setOrderNotice] = useState(null);

  // Order filter state
  const [orderFilter, setOrderFilter] = useState('ALL');
  const [orderQuery, setOrderQuery] = useState('');

  const selectedTierMeta = TICKET_TIERS[selectedTier] ?? TICKET_TIERS.GENERAL;
  const selectedTierInv = state.tiers[selectedTier];
  const maxAllowedQty = Math.max(
    1,
    Math.min(selectedTierMeta.maxPerOrder, selectedTierInv?.available ?? 1),
  );
  const livePricing = calculateTicketPrice(selectedTier, surgeFactor);
  const liveOrderTotal = parseFloat((livePricing.total * quantity).toFixed(2));

  const occupancyPct = state.totalCapacity > 0
    ? ((state.soldCount / state.totalCapacity) * 100).toFixed(1)
    : '0.0';

  const noShowCount = Math.max(0, state.soldCount - state.checkedInCount);
  const noShowRate = state.soldCount > 0
    ? ((noShowCount / state.soldCount) * 100).toFixed(1)
    : '0.0';

  const quickBarcodes = useMemo(() => {
    return Object.values(state.seats)
      .filter((s) => s.status === TICKET_STATUS.SOLD)
      .slice(0, 4)
      .map((s) => s.barcode);
  }, [state.seats]);

  const filteredOrders = useMemo(() => {
    return Object.values(state.orders)
      .filter((ord) => {
        if (orderFilter !== 'ALL' && ord.status !== orderFilter) return false;
        if (!orderQuery.trim()) return true;
        const q = orderQuery.trim().toLowerCase();
        return (
          ord.orderId.toLowerCase().includes(q)
          || ord.buyer.name.toLowerCase().includes(q)
          || ord.barcodes.some((b) => b.toLowerCase().includes(q))
        );
      })
      .reverse();
  }, [state.orders, orderFilter, orderQuery]);

  const revenueBreakdown = useMemo(() => {
    return Object.values(state.tiers).map((t) => {
      const pricing = calculateTicketPrice(t.tierId);
      const tierRevenue = parseFloat((t.sold * pricing.total).toFixed(2));
      return {
        tierId: t.tierId,
        label: TICKET_TIERS[t.tierId].label,
        sold: t.sold,
        available: t.available,
        unitPrice: pricing.total,
        tierRevenue,
      };
    });
  }, [state.tiers]);

  const handleSelectTier = (tierId) => {
    setSelectedTier(tierId);
    const maxCap = TICKET_TIERS[tierId]?.maxPerOrder ?? 1;
    if (quantity > maxCap) setQuantity(maxCap);
  };

  const handlePlaceOrder = (e) => {
    e.preventDefault();
    const tierInv = state.tiers[selectedTier];
    if (!tierInv || tierInv.available < quantity) {
      setOrderNotice({ type: 'error', message: `Insufficient seats available in ${selectedTierMeta.label}.` });
      return;
    }
    if (!buyerName.trim() || !buyerEmail.trim()) {
      setOrderNotice({ type: 'warning', message: 'Please enter buyer name and email address.' });
      return;
    }

    const orderId = `ORD-${String(state.orderSeq).padStart(6, '0')}`;
    const updatedSeats = { ...state.seats };
    const allocated = [];

    Object.keys(updatedSeats).forEach((code) => {
      const seat = updatedSeats[code];
      if (allocated.length < quantity && seat.tierId === selectedTier && seat.status === TICKET_STATUS.AVAILABLE) {
        updatedSeats[code] = { ...seat, status: TICKET_STATUS.SOLD, orderId };
        allocated.push(code);
      }
    });

    const newOrder = {
      orderId,
      tierId: selectedTier,
      quantity: allocated.length,
      barcodes: allocated,
      buyer: { name: buyerName.trim(), email: buyerEmail.trim() },
      pricing: { ...livePricing, quantity: allocated.length, orderTotal: liveOrderTotal },
      status: TICKET_STATUS.SOLD,
      placedAt: new Date().toISOString(),
      transferHistory: [],
    };

    setState((prev) => ({
      ...prev,
      soldCount: prev.soldCount + allocated.length,
      revenue: parseFloat((prev.revenue + liveOrderTotal).toFixed(2)),
      orderSeq: prev.orderSeq + 1,
      seats: updatedSeats,
      tiers: {
        ...prev.tiers,
        [selectedTier]: {
          ...prev.tiers[selectedTier],
          available: prev.tiers[selectedTier].available - allocated.length,
          sold: prev.tiers[selectedTier].sold + allocated.length,
        },
      },
      orders: { ...prev.orders, [orderId]: newOrder },
    }));

    setBuyerName('');
    setBuyerEmail('');
    setOrderNotice({
      type: 'success',
      message: `Issued ${orderId} (${allocated.length} × ${selectedTierMeta.label}) — £${liveOrderTotal.toFixed(2)}.`,
    });
  };

  const handleCheckIn = (e) => {
    e.preventDefault();
    const code = scanInput.trim().toUpperCase();
    if (!validateBarcodeFormat(code)) {
      setScanFeedback({ type: 'error', message: 'Invalid barcode format. Must be 12 uppercase alphanumeric characters.' });
      return;
    }
    const seat = state.seats[code];
    if (!seat) {
      setScanFeedback({ type: 'error', message: `Barcode ${code} not found in ${state.eventId}.` });
      return;
    }
    if (seat.status === TICKET_STATUS.CHECKED_IN) {
      setScanFeedback({ type: 'warning', message: `Duplicate scan: ${code} already checked in via ${seat.gateId}.` });
      return;
    }
    if (seat.status !== TICKET_STATUS.SOLD) {
      setScanFeedback({ type: 'error', message: `Ticket ${code} is ${seat.status.toLowerCase()} and invalid for entry.` });
      return;
    }

    setState((prev) => ({
      ...prev,
      checkedInCount: prev.checkedInCount + 1,
      seats: {
        ...prev.seats,
        [code]: {
          ...prev.seats[code],
          status: TICKET_STATUS.CHECKED_IN,
          checkedInAt: new Date().toISOString(),
          gateId: selectedGate,
        },
      },
    }));

    setScanFeedback({
      type: 'success',
      message: `Entry granted at ${selectedGate} — Zone ${seat.zone}, Row ${seat.row}, Seat ${seat.seat}.`,
    });
    setScanInput('');
  };

  const handleTransferTicket = (barcode, newHolder) => {
    const seat = state.seats[barcode];
    if (!seat) return;
    const order = state.orders[seat.orderId];
    if (!order) return;

    const transferEntry = {
      from: { ...order.buyer },
      to: newHolder,
      at: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      orders: {
        ...prev.orders,
        [order.orderId]: {
          ...prev.orders[order.orderId],
          buyer: newHolder,
          status: TICKET_STATUS.TRANSFERRED,
          transferHistory: [...prev.orders[order.orderId].transferHistory, transferEntry],
        },
      },
    }));

    setOrderNotice({
      type: 'success',
      message: `Transferred ticket ${barcode} to ${newHolder.name}.`,
    });
  };

  const handleCancelOrder = (orderId) => {
    const order = state.orders[orderId];
    if (!order) return;

    const updatedSeats = { ...state.seats };
    let refundable = 0;

    order.barcodes.forEach((code) => {
      const seat = updatedSeats[code];
      if (seat && seat.status !== TICKET_STATUS.CHECKED_IN) {
        updatedSeats[code] = { ...seat, status: TICKET_STATUS.AVAILABLE, orderId: null };
        refundable += 1;
      }
    });

    const refundAmount = parseFloat((order.pricing.orderTotal * (refundable / order.quantity)).toFixed(2));

    setState((prev) => ({
      ...prev,
      soldCount: prev.soldCount - refundable,
      revenue: parseFloat((prev.revenue - refundAmount).toFixed(2)),
      seats: updatedSeats,
      tiers: {
        ...prev.tiers,
        [order.tierId]: {
          ...prev.tiers[order.tierId],
          available: prev.tiers[order.tierId].available + refundable,
          sold: prev.tiers[order.tierId].sold - refundable,
        },
      },
      orders: {
        ...prev.orders,
        [orderId]: {
          ...prev.orders[orderId],
          status: TICKET_STATUS.REFUNDED,
          cancelledAt: new Date().toISOString(),
        },
      },
    }));

    setOrderNotice({
      type: 'warning',
      message: `Refunded ${orderId} (${refundable} seat(s)) — £${refundAmount.toFixed(2)} returned.`,
    });
  };

  const tabs = [
    { id: 'inventory', label: 'Box Office',    icon: Ticket },
    { id: 'checkin',   label: 'Gate Check-In', icon: QrCode },
    { id: 'orders',    label: 'Orders',        icon: CreditCard },
    { id: 'revenue',   label: 'Revenue',       icon: BarChart3 },
  ];

  return (
    <div className="bg-slate-950/95 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-900 via-slate-900 to-blue-950/30">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-300">
            <Ticket className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold tracking-tight text-white">Event Ticketing &amp; Box Office</h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> FIFA/UEFA Standard
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {eventTitle} · <span className="font-mono text-slate-300">{state.eventId}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-700 text-slate-200">
            Occupancy: <strong className="text-blue-300">{occupancyPct}%</strong>
          </span>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/40">
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-blue-400" /> Tickets Sold
          </div>
          <div className="text-lg font-bold text-white mt-0.5">
            {state.soldCount} <span className="text-xs font-normal text-slate-500">/ {state.totalCapacity}</span>
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <CreditCard className="w-3.5 h-3.5 text-emerald-400" /> Gross Revenue
          </div>
          <div className="text-lg font-bold text-emerald-300 mt-0.5">£{state.revenue.toFixed(2)}</div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <QrCode className="w-3.5 h-3.5 text-cyan-400" /> Gate Check-Ins
          </div>
          <div className="text-lg font-bold text-cyan-300 mt-0.5">
            {state.checkedInCount} <span className="text-xs font-normal text-slate-500">/ {state.soldCount}</span>
          </div>
        </div>

        <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2">
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> No-Show Rate
          </div>
          <div className="text-lg font-bold text-amber-300 mt-0.5">{noShowRate}%</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 px-5 pt-3 pb-2 border-b border-slate-800/80">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Feedback Banner */}
      {orderNotice && (
        <div className="px-5 pt-3">
          <div className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${getFeedbackClasses(orderNotice.type)}`}>
            <span>{orderNotice.message}</span>
            <button
              type="button"
              onClick={() => setOrderNotice(null)}
              className="text-xs opacity-70 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Tab Body */}
      <div className="p-5">
        {activeTab === 'inventory' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Tier List */}
            <div className="lg:col-span-2 space-y-2.5">
              <div className="flex items-center justify-between mb-1">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Seat Allocations by Tier
                </h4>
                <span className="text-xs text-slate-500">5% booking fee applied</span>
              </div>
              {Object.values(state.tiers).map((tierData) => (
                <TierAvailabilityRow
                  key={tierData.tierId}
                  tierData={tierData}
                  isSelected={selectedTier === tierData.tierId}
                  onSelectTier={handleSelectTier}
                />
              ))}
            </div>

            {/* Issue Order Form */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 h-fit space-y-3">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-400" />
                <h4 className="text-sm font-bold text-white">Issue Ticket Order</h4>
              </div>

              <form onSubmit={handlePlaceOrder} className="space-y-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Ticket Tier</label>
                  <select
                    value={selectedTier}
                    onChange={(e) => handleSelectTier(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                  >
                    {Object.keys(state.tiers).map((id) => (
                      <option key={id} value={id}>
                        {TICKET_TIERS[id].label} (£{TICKET_TIERS[id].basePrice})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Quantity (max {maxAllowedQty})
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={maxAllowedQty}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Math.min(maxAllowedQty, Number(e.target.value) || 1)))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-400" /> Demand Surge
                    </label>
                    <select
                      value={surgeFactor}
                      onChange={(e) => setSurgeFactor(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                    >
                      <option value={1.0}>1.0x Standard</option>
                      <option value={1.25}>1.25x High Demand</option>
                      <option value={1.5}>1.5x Derby Peak</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Buyer Full Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Tariq Mahmood"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Buyer Email</label>
                  <input
                    type="email"
                    placeholder="tariq@example.com"
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div className="rounded-lg bg-slate-950/90 border border-slate-800 p-2.5 space-y-1 text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>Net ({quantity} × £{livePricing.net.toFixed(2)})</span>
                    <span>£{(livePricing.net * quantity).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Service Fee (5%)</span>
                    <span>£{(livePricing.serviceFee * quantity).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-emerald-300 pt-1 border-t border-slate-800">
                    <span>Order Total</span>
                    <span>£{liveOrderTotal.toFixed(2)}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!selectedTierInv || selectedTierInv.available < 1}
                  className="w-full py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40 transition-colors"
                >
                  Issue {quantity} Ticket{quantity > 1 ? 's' : ''}
                </button>
              </form>
            </div>
          </div>
        )}

        {activeTab === 'checkin' && (
          <div className="space-y-4">
            <form onSubmit={handleCheckIn} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">12-Char Ticket Barcode</label>
                <input
                  type="text"
                  maxLength={12}
                  placeholder="Enter or select barcode below"
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value.toUpperCase())}
                  className="w-full font-mono bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Entry Gate</label>
                <select
                  value={selectedGate}
                  onChange={(e) => setSelectedGate(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                >
                  {GATE_OPTIONS.map((gate) => (
                    <option key={gate} value={gate}>{gate}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white transition-colors"
                >
                  Scan &amp; Admit
                </button>
              </div>
            </form>

            {quickBarcodes.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-400">Pending sold barcodes:</span>
                {quickBarcodes.map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setScanInput(code)}
                    className="px-2 py-1 rounded-lg font-mono bg-slate-900 border border-slate-700 text-cyan-300 hover:border-cyan-500/50 transition-colors"
                  >
                    {code}
                  </button>
                ))}
              </div>
            )}

            {scanFeedback && (
              <div className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${getFeedbackClasses(scanFeedback.type)}`}>
                {scanFeedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <XCircle className="w-4 h-4 flex-shrink-0" />}
                <span>{scanFeedback.message}</span>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Recent Gate Admissions
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {Object.values(state.seats)
                  .filter((s) => s.status === TICKET_STATUS.CHECKED_IN)
                  .slice(0, 6)
                  .map((seat) => (
                    <div
                      key={seat.barcode}
                      className="flex items-center justify-between rounded-xl bg-slate-900/70 border border-slate-800 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-emerald-300">{seat.barcode}</span>
                        <span className="text-slate-400 ml-2">
                          {seat.zone} · R{seat.row} S{seat.seat}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-semibold">
                        {seat.gateId}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search order ID, buyer, or barcode..."
                  value={orderQuery}
                  onChange={(e) => setOrderQuery(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex gap-1">
                {['ALL', 'SOLD', 'TRANSFERRED', 'REFUNDED'].map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setOrderFilter(status)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      orderFilter === status
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {filteredOrders.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-500">
                  No orders match the current filter.
                </div>
              ) : (
                filteredOrders.map((order) => (
                  <OrderRow
                    key={order.orderId}
                    order={order}
                    seats={state.seats}
                    onTransfer={handleTransferTicket}
                    onCancel={handleCancelOrder}
                  />
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'revenue' && (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 text-slate-400 uppercase text-[11px]">
                  <tr>
                    <th className="px-3 py-2.5">Tier</th>
                    <th className="px-3 py-2.5 text-right">Sold</th>
                    <th className="px-3 py-2.5 text-right">Available</th>
                    <th className="px-3 py-2.5 text-right">Unit Price</th>
                    <th className="px-3 py-2.5 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {revenueBreakdown.map((row) => (
                    <tr key={row.tierId} className="bg-slate-950/60 hover:bg-slate-900/50">
                      <td className="px-3 py-2.5 font-semibold text-slate-200">{row.label}</td>
                      <td className="px-3 py-2.5 text-right text-slate-300">{row.sold}</td>
                      <td className="px-3 py-2.5 text-right text-slate-400">{row.available}</td>
                      <td className="px-3 py-2.5 text-right text-slate-300">£{row.unitPrice.toFixed(2)}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-emerald-300">£{row.tierRevenue.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900/70 border border-slate-800 px-4 py-3 text-xs">
              <span className="text-slate-400">
                Reconciled Orders: <strong className="text-slate-200">{Object.keys(state.orders).length}</strong> · Checked-In Attendance: <strong className="text-cyan-300">{state.checkedInCount}</strong>
              </span>
              <span className="text-sm font-bold text-emerald-300">
                Total Gross Revenue: £{state.revenue.toFixed(2)} GBP
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

EventTicketingCard.propTypes = {
  eventId:        PropTypes.string,
  eventTitle:     PropTypes.string,
  seatAllotments: PropTypes.objectOf(PropTypes.number),
  initialOrders:  PropTypes.arrayOf(
    PropTypes.shape({
      orderId:     PropTypes.string,
      tierId:      PropTypes.string.isRequired,
      quantity:    PropTypes.number.isRequired,
      buyer:       PropTypes.shape({ name: PropTypes.string, email: PropTypes.string }).isRequired,
      autoCheckIn: PropTypes.bool,
      surgeFactor: PropTypes.number,
    }),
  ),
};

EventTicketingCard.defaultProps = {
  eventId:    'EVT-2026-DEC02',
  eventTitle: 'Premier Cup Quarter-Final — Floodlit Matchday',
  seatAllotments: {
    GENERAL:   120,
    EARLYBIRD: 40,
    STUDENT:   30,
    FAMILY:    20,
    PREMIUM:   35,
    VIP:       16,
    CORPORATE: 6,
    PRESS:     10,
  },
  initialOrders: [
    { tierId: 'VIP',     quantity: 2, buyer: { name: 'Elena Vance',   email: 'elena.vance@vipclub.co.uk' }, autoCheckIn: true },
    { tierId: 'GENERAL', quantity: 4, buyer: { name: 'Arif Rahman',   email: 'arif.rahman@mail.com' },      autoCheckIn: true },
    { tierId: 'PREMIUM', quantity: 2, buyer: { name: 'Hannah Brooks', email: 'h.brooks@sportgroup.uk' },    autoCheckIn: false },
  ],
};
