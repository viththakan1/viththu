import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { api } from '../services/api';
import { useStore } from '../context/StoreContext';
import {
  Search,
  Package,
  Truck,
  CheckCircle2,
  Clock,
  MapPin,
  Copy,
  Check,
  ExternalLink,
  AlertCircle,
  ArrowRight
} from 'lucide-react';

const TRACK_STAGES = [
  { key: 'Pending', label: 'Pending', desc: 'Order received' },
  { key: 'Processing', label: 'Processing', desc: 'Packed at warehouse' },
  { key: 'Shipped', label: 'Shipped', desc: 'With courier partner' },
  { key: 'Delivered', label: 'Delivered', desc: 'Handed to recipient' }
];

const resolveStageIndex = (status = '') => {
  const s = String(status).toLowerCase();
  if (s.includes('cancel')) return -1;
  if (s.includes('deliver')) return 3;
  if (s.includes('ship') || s.includes('transit') || s.includes('courier') || s.includes('dispatch')) return 2;
  if (s.includes('process') || s.includes('pack')) return 1;
  return 0;
};

export const TrackOrderPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { formatPrice, showToast } = useStore();

  const initialOrder = searchParams.get('order') || '';
  const initialContact = searchParams.get('contact') || '';

  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [contact, setContact] = useState(initialContact);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [trackedOrder, setTrackedOrder] = useState(null);
  const [copiedWaybill, setCopiedWaybill] = useState(false);

  const performLookup = async (ordNo, contactVal) => {
    const cleanOrder = String(ordNo || '').trim();
    const cleanContact = String(contactVal || '').trim();
    if (!cleanOrder || !cleanContact) {
      setError('Please enter both your Order Number and Email or Phone Number.');
      return;
    }

    setIsLoading(true);
    setError('');
    try {
      const res = await api.trackOrder(cleanOrder, cleanContact);
      if (res?.success && res?.order) {
        setTrackedOrder(res.order);
      } else {
        setTrackedOrder(null);
        setError(res?.error || 'Order could not be found.');
      }
    } catch (err) {
      setTrackedOrder(null);
      setError(err.message || 'No matching order found for those details.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (initialOrder && initialContact) {
      performLookup(initialOrder, initialContact);
    }
  }, [initialOrder, initialContact]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSearchParams({ order: orderNumber.trim(), contact: contact.trim() });
    performLookup(orderNumber, contact);
  };

  const handleCopyWaybill = (code) => {
    if (!code) return;
    navigator.clipboard?.writeText(code);
    setCopiedWaybill(true);
    showToast(`Waybill ${code} copied!`, 'info');
    setTimeout(() => setCopiedWaybill(false), 2000);
  };

  const stageIdx = trackedOrder ? resolveStageIndex(trackedOrder.status) : 0;

  return (
    <div className="min-h-[80vh] bg-[#FAF7F2] py-10 sm:py-14 px-4">
      <div className="max-w-3xl mx-auto space-y-8">
        {/* Header */}
        <div className="text-center space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E8E0D4] text-[#B8925A] text-[11px] font-bold uppercase tracking-wider">
            <Truck className="w-3.5 h-3.5" />
            <span>Live Order Tracking</span>
          </span>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#1E1C1A]">
            Track Your HaveItAll.lk Order
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto">
            Enter your Order Number and the Email or Telephone Number used at checkout to view real-time parcel status.
          </p>
        </div>

        {/* Lookup Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl border border-[#E8E0D4] p-5 sm:p-7 shadow-xs space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#1E1C1A] mb-1.5">
                Order Number *
              </label>
              <input
                type="text"
                required
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="e.g. ORD-123456"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E0D4] bg-[#FAF7F2]/60 focus:bg-white text-xs sm:text-sm text-[#1E1C1A] focus:outline-none focus:border-[#B8925A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1E1C1A] mb-1.5">
                Email or Telephone Number *
              </label>
              <input
                type="text"
                required
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="e.g. 0771234567 or you@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E0D4] bg-[#FAF7F2]/60 focus:bg-white text-xs sm:text-sm text-[#1E1C1A] focus:outline-none focus:border-[#B8925A]"
              />
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#1E1C1A] hover:bg-[#33302d] text-[#FAF7F2] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <Search className="w-4 h-4 text-[#B8925A]" />
            <span>{isLoading ? 'Checking Order...' : 'Track Order'}</span>
          </button>
        </form>

        {/* Tracked Order Result */}
        {trackedOrder && (
          <div className="bg-white rounded-3xl border border-[#E8E0D4] overflow-hidden shadow-sm">
            {/* Top Bar */}
            <div className="p-5 sm:p-6 bg-[#FAF7F2] border-b border-[#E8E0D4] flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-mono font-extrabold text-base sm:text-lg text-[#1E1C1A]">
                    #{trackedOrder.id}
                  </span>
                  <span className="px-3 py-0.5 rounded-full text-xs font-bold bg-[#B8925A]/15 text-[#1E1C1A] border border-[#B8925A]/30">
                    {trackedOrder.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Ordered on {trackedOrder.createdAt ? new Date(trackedOrder.createdAt).toLocaleDateString() : '—'}
                  {trackedOrder.deliveredAt && ` • Delivered on ${new Date(trackedOrder.deliveredAt).toLocaleDateString()}`}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[11px] uppercase tracking-wider text-slate-400 font-bold block">Total</span>
                <span className="text-lg font-extrabold text-[#1E1C1A]">{formatPrice(trackedOrder.total || 0)}</span>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-6">
              {/* 4-Stage Visual Progress Bar */}
              {stageIdx >= 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {TRACK_STAGES.map((stage, idx) => {
                    const completed = idx <= stageIdx;
                    const isCurrent = idx === stageIdx;
                    return (
                      <div
                        key={stage.key}
                        className={`p-3 rounded-2xl border transition-all ${
                          completed
                            ? 'bg-[#FAF7F2] border-[#B8925A] text-[#1E1C1A]'
                            : 'bg-white border-slate-100 text-slate-400'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          {completed ? (
                            <CheckCircle2 className={`w-4 h-4 ${isCurrent ? 'text-[#B8925A]' : 'text-emerald-600'}`} />
                          ) : (
                            <Clock className="w-4 h-4 text-slate-300" />
                          )}
                          <span className="text-xs font-bold">{stage.label}</span>
                        </div>
                        <p className="text-[11px] opacity-80">{stage.desc}</p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold">
                  This order was cancelled. Please contact HaveItAll.lk support for assistance.
                </div>
              )}

              {/* Courier & Tracking Info */}
              <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E8E0D4] flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold block">Courier Partner</span>
                  <span className="font-bold text-[#1E1C1A] text-sm">{trackedOrder.courierName}</span>
                </div>
                {trackedOrder.trackingNumber && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-3 py-1.5 rounded-xl bg-white border border-[#E8E0D4] font-mono font-bold text-[#1E1C1A]">
                      {trackedOrder.trackingNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyWaybill(trackedOrder.trackingNumber)}
                      className="p-2 rounded-xl bg-white border border-[#E8E0D4] hover:border-[#B8925A] text-[#1E1C1A] cursor-pointer"
                      title="Copy Tracking Number"
                    >
                      {copiedWaybill ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    <a
                      href={trackedOrder.trackingUrl || 'https://www.fdedomestic.com/tracking.php'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-[#B8925A] text-white font-bold inline-flex items-center gap-1.5 hover:opacity-90"
                    >
                      <span>Live Courier</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>

              {/* Items List */}
              {Array.isArray(trackedOrder.products) && trackedOrder.products.length > 0 && (
                <div className="space-y-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-[#B8925A]" />
                    <span>Order Summary ({trackedOrder.products.length} items)</span>
                  </h2>
                  <div className="divide-y divide-[#E8E0D4] border border-[#E8E0D4] rounded-2xl overflow-hidden">
                    {trackedOrder.products.map((item, idx) => (
                      <div key={idx} className="p-3 bg-white flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-3 min-w-0">
                          {item.image && (
                            <img src={item.image} alt={item.name} className="w-11 h-11 rounded-lg object-cover border border-slate-100 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-[#1E1C1A] truncate">{item.name}</p>
                            <p className="text-slate-500">Qty: {item.qty || 1} &times; {formatPrice(item.price || 0)}</p>
                          </div>
                        </div>
                        <span className="font-bold text-[#1E1C1A] shrink-0">
                          {formatPrice((Number(item.price) || 0) * (Number(item.qty) || 1))}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Destination Footer */}
              <div className="pt-2 border-t border-[#E8E0D4] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#B8925A] shrink-0" />
                  <span>
                    <strong className="text-[#1E1C1A]">{trackedOrder.customer}</strong> • {trackedOrder.address}
                  </span>
                </div>
                <Link to="/shop" className="font-bold text-[#B8925A] hover:underline inline-flex items-center gap-1">
                  <span>Continue Shopping</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
