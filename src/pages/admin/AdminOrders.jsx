import React, { useState, useEffect } from 'react';
import { useStore } from '../../context/StoreContext';
import { ShippingWaybill } from '../../components/common/ShippingWaybill';
import { FARDAR_CITIES_BY_DISTRICT } from '../../utils/fardarCities';
import {
  ShoppingBag,
  Search,
  Filter,
  Eye,
  CheckCircle,
  Clock,
  Truck,
  X,
  CreditCard,
  MessageSquare,
  Printer,
  Tag,
  FileText,
  Barcode,
  Hash,
  Save,
  Plus,
  RefreshCw,
  AlertTriangle,
  ArrowRight,
  Layers,
  Copy,
  Check,
  Trash2,
  Edit
} from 'lucide-react';

export const AdminOrders = () => {
  const {
    orders,
    refreshOrders,
    updateOrderStatus,
    arrangePartialDelivery,
    updateOrder,
    deleteOrder,
    formatPrice,
    settings,
    waybillSettings,
    updateWaybillSettings,
    incrementWaybillNumber,
    assignWaybillToOrder,
    syncUnassignedOrdersWithWaybills,
    requestFardarPickup,
    requestFardarExistingPickup,
    requestBatchFardarPickup,
    showToast
  } = useStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [viewingOrder, setViewingOrder] = useState(null);
  const [waybillOrder, setWaybillOrder] = useState(null);
  const [loadingPickupOrderId, setLoadingPickupOrderId] = useState(null);
  const [isBatchDispatching, setIsBatchDispatching] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedItemIndices, setSelectedItemIndices] = useState([]);
  const [isArrangingDelivery, setIsArrangingDelivery] = useState(false);

  // Auto-select unshipped items whenever opening or updating an order in details view
  useEffect(() => {
    if (!viewingOrder) {
      setSelectedItemIndices([]);
      return;
    }
    const pendingIdxs = (viewingOrder.products || [])
      .map((item, idx) =>
        ['Dispatched', 'Shipped', 'Delivered'].includes(item.fulfillmentStatus) ? -1 : idx
      )
      .filter((idx) => idx !== -1);
    setSelectedItemIndices(pendingIdxs);
  }, [viewingOrder?.id, viewingOrder?.products]);

  const handleToggleItemSelection = (idx) => {
    setSelectedItemIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleArrangeSelectedDelivery = async (dispatchMethod = 'local') => {
    if (!viewingOrder || selectedItemIndices.length === 0) {
      showToast('Please select at least one product to arrange delivery.', 'error');
      return;
    }
    const items = viewingOrder.products || [];
    const selectedSubtotal = selectedItemIndices.reduce((sum, idx) => {
      const p = items[idx];
      return p ? sum + (Number(p.price) || 0) * Math.max(1, Number(p.qty) || 1) : sum;
    }, 0);
    const isFirstBatch = !(Array.isArray(viewingOrder.shipments) && viewingOrder.shipments.length > 0);
    const shippingExtra = isFirstBatch ? (Number(viewingOrder.shipping) || 0) : 0;
    const discountSubtract = isFirstBatch ? (Number(viewingOrder.discount) || 0) : 0;
    const parcelTotal = Math.max(0, selectedSubtotal + shippingExtra - discountSubtract);

    setIsArrangingDelivery(true);
    try {
      const res = await arrangePartialDelivery(viewingOrder.id, {
        selectedIndices: selectedItemIndices,
        dispatchMethod,
        parcelTotal
      });
      if (res?.success && res.order) {
        setViewingOrder(res.order);
      }
    } finally {
      setIsArrangingDelivery(false);
    }
  };

  // Poll and fetch live orders from MongoDB Atlas
  useEffect(() => {
    if (typeof refreshOrders === 'function') {
      refreshOrders();
    }
    const interval = setInterval(() => {
      if (typeof refreshOrders === 'function') {
        refreshOrders();
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [refreshOrders]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      if (typeof refreshOrders === 'function') {
        await refreshOrders();
        showToast('Live orders synchronized with database!', 'success');
      }
    } catch {
      showToast('Failed to refresh orders', 'error');
    } finally {
      setIsRefreshing(false);
    }
  };
  const [editFormData, setEditFormData] = useState({
    customer: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    paymentMethod: 'Cash on Delivery',
    status: 'Processing',
    total: '',
    shipping: 0,
    waybillNumber: '',
    trackingNumber: '',
    notes: ''
  });

  // Waybill barcode sticker sequence state
  const [startNo, setStartNo] = useState(waybillSettings?.startNumber || 18666200);
  const [endNo, setEndNo] = useState(waybillSettings?.endNumber || 18667000);
  const [currentNo, setCurrentNo] = useState(waybillSettings?.currentNumber || 18666233);
  const [autoInc, setAutoInc] = useState(waybillSettings?.autoIncrement ?? true);

  useEffect(() => {
    if (waybillSettings) {
      setStartNo(waybillSettings.startNumber || 18666200);
      setEndNo(waybillSettings.endNumber || 18667000);
      setCurrentNo(waybillSettings.currentNumber || 18666233);
      setAutoInc(waybillSettings.autoIncrement ?? true);
    }
  }, [waybillSettings]);

  const totalStickers = Math.max(0, Number(endNo) - Number(startNo) + 1);
  const usedStickers = Math.max(0, Number(currentNo) - Number(startNo));
  const remainingStickers = Math.max(0, Number(endNo) - Number(currentNo) + 1);
  const percentageUsed = totalStickers > 0 ? Math.min(100, Math.round((usedStickers / totalStickers) * 100)) : 0;

  const handleSaveWaybillSettings = (e) => {
    e.preventDefault();
    updateWaybillSettings({
      startNumber: Number(startNo),
      endNumber: Number(endNo),
      currentNumber: Number(currentNo),
      autoIncrement: autoInc
    });
  };

  const handleFardarDispatch = async (orderId) => {
    setLoadingPickupOrderId(orderId);
    try {
      await requestFardarPickup(orderId);
    } finally {
      setLoadingPickupOrderId(null);
    }
  };

  const handleBatchFardarDispatch = async () => {
    const unassigned = orders.filter(o => !o.waybillNumber || !o.waybillNumber.startsWith('API'));
    if (unassigned.length === 0) {
      alert('All orders already have official Fardar Express Domestic waybills assigned!');
      return;
    }
    if (!window.confirm(`Request official Fardar Express Domestic pickups for ${unassigned.length} order(s)?`)) {
      return;
    }
    setIsBatchDispatching(true);
    try {
      await requestBatchFardarPickup(unassigned.map(o => o.id));
    } finally {
      setIsBatchDispatching(false);
    }
  };

  const handleOpenEdit = (order) => {
    setEditingOrder(order);
    setEditFormData({
      customer: order.customer || '',
      phone: order.phone || '',
      email: order.email || '',
      address: order.address || '',
      city: order.city || '',
      paymentMethod: order.paymentMethod || 'Cash on Delivery',
      status: order.status || 'Processing',
      total: order.total !== undefined ? order.total : '',
      shipping: order.shipping || 0,
      waybillNumber: order.waybillNumber || '',
      trackingNumber: order.trackingNumber || order.waybillNumber || '',
      notes: order.notes || ''
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingOrder) return;
    if (!editFormData.customer.trim()) {
      showToast('Customer name is required', 'error');
      return;
    }
    setIsSavingEdit(true);
    try {
      const updatedPayload = {
        ...editFormData,
        total: Number(editFormData.total) || 0,
        shipping: Number(editFormData.shipping) || 0,
        waybillNumber: editFormData.waybillNumber.trim(),
        trackingNumber: (editFormData.waybillNumber || editFormData.trackingNumber || '').trim()
      };
      const res = await updateOrder(editingOrder.id, updatedPayload);
      if (res && res.success) {
        if (viewingOrder && viewingOrder.id === editingOrder.id) {
          setViewingOrder(prev => ({ ...prev, ...updatedPayload }));
        }
        setEditingOrder(null);
      }
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteOrder = async (order) => {
    if (!order || !order.id) return;
    const confirmMsg = `Are you sure you want to PERMANENTLY DELETE Order #${order.id} for "${order.customer}"?\n\nThis will remove the order from MongoDB Atlas and cannot be undone.`;
    if (!window.confirm(confirmMsg)) return;

    setIsDeleting(true);
    try {
      const res = await deleteOrder(order.id);
      if (res && res.success) {
        if (viewingOrder && viewingOrder.id === order.id) {
          setViewingOrder(null);
        }
        if (editingOrder && editingOrder.id === order.id) {
          setEditingOrder(null);
        }
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Delivered':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'Partially Shipped':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'Shipped':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'Processing':
        return 'bg-cyan-100 text-cyan-800 border-cyan-200';
      case 'Payment Review':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  const filtered = orders
    .filter(o => {
      const matchesSearch =
        o.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        o.customer.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (o.phone && o.phone.includes(searchTerm));
      const matchesStatus = selectedStatus === 'All' || o.status === selectedStatus;
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      const dateA = new Date(a.createdAt || a.date || 0).getTime();
      const dateB = new Date(b.createdAt || b.date || 0).getTime();
      return dateB - dateA;
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-slate-900">
            Orders & Shipments
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Track customer deliveries, confirm bank transfer payments & update status ({orders.length} orders).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold transition-all inline-flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
            title="Fetch latest customer orders from MongoDB Atlas"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Syncing...' : 'Sync Live Orders'}</span>
          </button>
        </div>
      </div>

      {/* Fardar Express Domestic (FED) Integration Hub */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 text-white p-5 rounded-3xl shadow-sm border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-3 bg-red-600/20 border border-red-500/30 text-red-400 rounded-2xl shrink-0">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading text-base sm:text-lg font-bold text-white">
                Fardar Express Domestic (PVT) LTD
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-black uppercase tracking-wider">
                Client ID: 11203 (Active)
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Official courier partner for HaveItAll.lk islandwide delivery. 1-click pickup requests automatically generate official Fardar waybill barcodes & register COD collections.
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
              <span className="font-semibold text-white">Callback Webhook:</span>
              <code className="px-2 py-0.5 rounded-md bg-slate-800 text-cyan-300 font-mono text-[11px] border border-slate-700">
                https://haveitall.lk/api/courier/fardar/callback
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText('https://haveitall.lk/api/courier/fardar/callback');
                  showToast('Callback URL copied to clipboard!', 'info');
                }}
                className="hover:text-white cursor-pointer transition-colors p-1"
                title="Copy Callback URL"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isBatchDispatching}
            onClick={handleBatchFardarDispatch}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white text-xs font-bold transition-all inline-flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
          >
            <Truck className={`w-4 h-4 ${isBatchDispatching ? 'animate-bounce text-yellow-300' : ''}`} />
            <span>{isBatchDispatching ? 'Booking Pickups...' : 'Dispatch All to Fardar'}</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search by Order ID, customer, phone..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500">Status:</label>
          <select
            value={selectedStatus}
            onChange={e => setSelectedStatus(e.target.value)}
            className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-none"
          >
            <option value="All">All Statuses</option>
            <option value="Payment Review">Payment Review</option>
            <option value="Processing">Processing</option>
            <option value="Partially Shipped">Partially Shipped</option>
            <option value="Shipped">Shipped</option>
            <option value="Delivered">Delivered</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="px-3 py-2 rounded-xl border border-slate-200 hover:border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Refresh orders from live database"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-cyan-600' : ''}`} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-100">
                <th className="py-3.5 px-4">Order ID & Date</th>
                <th className="py-3.5 px-4">Waybill Barcode</th>
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Payment</th>
                <th className="py-3.5 px-4">Total Amount</th>
                <th className="py-3.5 px-4">Current Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-600">
              {filtered.map(order => (
                <tr key={order.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-3.5 px-4">
                    <p className="font-mono font-bold text-slate-900">{order.id}</p>
                    <p className="text-[11px] text-slate-400">{order.date}</p>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-50 border border-cyan-200/60 font-mono text-cyan-950 font-bold text-[11px] shadow-2xs">
                      <Barcode className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
                      <span>{order.waybillNumber || 'Unassigned'}</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-bold text-slate-900">{order.customer}</p>
                    <p className="text-[11px] text-slate-400">{order.phone}</p>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="font-medium text-slate-700">{order.paymentMethod}</span>
                  </td>
                  <td className="py-3.5 px-4 font-bold text-slate-900">
                    {formatPrice(order.total)}
                  </td>
                  <td className="py-3.5 px-4">
                    <select
                      value={order.status}
                      onChange={(e) => updateOrderStatus(order.id, e.target.value)}
                      className={`text-[11px] font-bold border rounded-lg px-2.5 py-1 focus:outline-none ${getStatusBadge(order.status)}`}
                    >
                      <option value="Payment Review">Payment Review</option>
                      <option value="Processing">Processing</option>
                      <option value="Partially Shipped">Partially Shipped</option>
                      <option value="Shipped">Shipped</option>
                      <option value="Delivered">Delivered</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                    {Array.isArray(order.products) && order.products.some(p => p.fulfillmentStatus === 'Pending Restock') && (
                      <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                        <Clock className="w-2.5 h-2.5" />
                        <span>
                          {order.products.filter(p => p.fulfillmentStatus === 'Pending Restock').length} Pending Restock
                        </span>
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {(!order.waybillNumber || !order.waybillNumber.startsWith('API')) && (
                        <button
                          type="button"
                          onClick={() => handleFardarDispatch(order.id)}
                          disabled={loadingPickupOrderId === order.id}
                          className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-500 font-semibold text-xs transition-colors inline-flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
                          title="Request Fardar Express Pickup via Official API (11203)"
                        >
                          <Truck className={`w-3.5 h-3.5 ${loadingPickupOrderId === order.id ? 'animate-bounce text-yellow-300' : ''}`} />
                          <span>{loadingPickupOrderId === order.id ? 'Booking...' : 'Fardar'}</span>
                        </button>
                      )}
                      <button
                        onClick={() => setWaybillOrder(order)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 font-semibold text-xs transition-colors inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                        title="View & Print Courier Shipping Label (Waybill)"
                      >
                        <Tag className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Waybill</span>
                      </button>
                      <button
                        onClick={() => setViewingOrder(order)}
                        className="px-2.5 py-1.5 rounded-lg bg-cyan-50 text-cyan-800 hover:bg-cyan-100 font-semibold text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                        title="View Order Details"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Details</span>
                      </button>
                      <button
                        onClick={() => handleOpenEdit(order)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100 font-semibold text-xs transition-colors inline-flex items-center gap-1 shadow-2xs cursor-pointer border border-amber-200"
                        title="Edit Order Details"
                      >
                        <Edit className="w-3.5 h-3.5 text-amber-700" />
                        <span>Edit</span>
                      </button>
                      <button
                        onClick={() => handleDeleteOrder(order)}
                        disabled={isDeleting}
                        className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 hover:text-rose-800 font-semibold text-xs transition-colors inline-flex items-center justify-center shadow-2xs cursor-pointer border border-rose-200 disabled:opacity-50"
                        title="Delete Order Permanently"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* WAYBILL BARCODE STICKER SEQUENCE & SERIAL COUNTER MANAGER                  */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <div className="p-3 bg-gradient-to-br from-cyan-600 to-blue-700 text-white rounded-2xl shadow-md">
              <Barcode className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-heading text-lg font-bold text-slate-900">
                  Waybill Barcode Sticker Sequence & Roll Sync
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-cyan-100 text-cyan-900 text-[10px] font-black uppercase tracking-wider">
                  Auto +1 Per Order
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Sync with your physical Fardar Express Domestic (FED) sticker roll or barcode booklet. Every completed customer order automatically increments the waybill number by <strong>+1</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => incrementWaybillNumber(1)}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              title="Skip +1 if physical sticker was spoiled or damaged"
            >
              <Plus className="w-3.5 h-3.5 text-cyan-700" />
              <span>Skip +1 (Damaged Sticker)</span>
            </button>
            <button
              type="button"
              onClick={syncUnassignedOrdersWithWaybills}
              className="px-3 py-2 rounded-xl bg-cyan-50 hover:bg-cyan-100 text-cyan-800 text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              title="Auto-assign consecutive waybill numbers to existing orders without one"
            >
              <RefreshCw className="w-3.5 h-3.5 text-cyan-700" />
              <span>Assign to Existing Orders</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setWaybillOrder({
                  id: `NEXT-ORD`,
                  waybillNumber: String(currentNo),
                  customer: 'Next Customer Preview',
                  phone: '770000000',
                  address: 'Sri Lanka Delivery Destination',
                  total: 10500,
                  paymentMethod: 'Cash on Delivery',
                  status: 'Processing'
                });
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              title="Preview and test print next waybill label"
            >
              <Printer className="w-3.5 h-3.5 text-cyan-400" />
              <span>Preview Next Label (#{currentNo})</span>
            </button>
          </div>
        </div>

        {/* Live Inventory & Sequence Status Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
              Start Number
            </span>
            <span className="font-mono text-lg font-bold text-slate-800 mt-1 block">
              {startNo}
            </span>
            <span className="text-[10px] text-slate-500 mt-0.5 block">First sticker in roll</span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
              End Number
            </span>
            <span className="font-mono text-lg font-bold text-slate-800 mt-1 block">
              {endNo}
            </span>
            <span className="text-[10px] text-slate-500 mt-0.5 block">Last sticker in roll</span>
          </div>

          <div className="p-4 rounded-2xl bg-cyan-50/70 border border-cyan-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-cyan-800 uppercase tracking-wider block">
                Next Order Waybill
              </span>
              <span className="px-1.5 py-0.5 rounded bg-cyan-600 text-white text-[9px] font-extrabold uppercase">
                Active +1
              </span>
            </div>
            <span className="font-mono text-lg font-black text-cyan-950 mt-1 block">
              {currentNo}
            </span>
            <span className="text-[10px] text-cyan-700 mt-0.5 block">Assigned to next checkout</span>
          </div>

          <div className={`p-4 rounded-2xl border ${remainingStickers < 25 ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200/70'}`}>
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
              Stickers Remaining
            </span>
            <span className={`font-mono text-lg font-bold mt-1 block ${remainingStickers < 25 ? 'text-amber-700' : 'text-slate-800'}`}>
              {remainingStickers} / {totalStickers}
            </span>
            <span className="text-[10px] text-slate-500 mt-0.5 block">
              {usedStickers} stickers dispatched
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Sticker Roll Utilization: <strong>{percentageUsed}% used</strong></span>
            <span><strong>{remainingStickers} stickers left</strong> until #{endNo}</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
            <div
              className={`h-full transition-all duration-500 ${percentageUsed > 90 ? 'bg-amber-500' : 'bg-gradient-to-r from-cyan-500 to-blue-600'}`}
              style={{ width: `${percentageUsed}%` }}
            />
          </div>
        </div>

        {remainingStickers < 25 && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2.5 text-xs text-amber-800">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Low Waybill Sticker Warning:</strong> Only {remainingStickers} stickers remaining in this sequence batch. Please collect a new sticker roll from your courier partner and update the Start & End numbers.
            </span>
          </div>
        )}

        {/* Edit Configuration Form */}
        <form onSubmit={handleSaveWaybillSettings} className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Roll Start Number:
            </label>
            <input
              type="number"
              value={startNo}
              onChange={e => setStartNo(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono font-bold border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 bg-slate-50/50"
              placeholder="e.g. 18666200"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Roll End Number:
            </label>
            <input
              type="number"
              value={endNo}
              onChange={e => setEndNo(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono font-bold border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 bg-slate-50/50"
              placeholder="e.g. 18667000"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Current / Next Barcode Number:
            </label>
            <input
              type="number"
              value={currentNo}
              onChange={e => setCurrentNo(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono font-bold border border-cyan-300 rounded-xl focus:outline-none focus:border-cyan-600 bg-cyan-50/30 text-cyan-950"
              placeholder="e.g. 18666233"
              required
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Sequence</span>
            </button>
          </div>
        </form>

        <div className="flex items-center gap-2 pt-1 text-xs text-slate-600">
          <input
            type="checkbox"
            id="autoIncCheckbox"
            checked={autoInc}
            onChange={e => setAutoInc(e.target.checked)}
            className="w-4 h-4 text-cyan-600 rounded border-slate-300 focus:ring-cyan-500 cursor-pointer"
          />
          <label htmlFor="autoIncCheckbox" className="cursor-pointer select-none">
            <strong>Auto-Increment +1:</strong> Automatically advance the next waybill barcode number (+1) whenever a customer completes an order.
          </label>
        </div>
      </div>

      {/* Order Details Modal */}
      {viewingOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/60 backdrop-blur-sm"
          onClick={() => setViewingOrder(null)}
        >
          <div
            className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Fixed Modal Header */}
            <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-100 shrink-0 bg-white">
              <div className="min-w-0">
                <h3 className="font-heading text-base sm:text-lg font-bold text-slate-900 break-all">
                  Order Details: {viewingOrder.id}
                </h3>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border mt-1 inline-block ${getStatusBadge(viewingOrder.status)}`}>
                  {viewingOrder.status}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setViewingOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
                aria-label="Close order details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
              {/* Customer Details */}
              <div className="bg-slate-50 p-3.5 sm:p-4 rounded-xl space-y-1.5 text-xs text-slate-600 break-words">
                <p><strong>Customer:</strong> {viewingOrder.customer}</p>
                <p><strong>Phone:</strong> {viewingOrder.phone}</p>
                <p><strong>Email:</strong> {viewingOrder.email || 'N/A'}</p>
                <p><strong>Delivery Destination:</strong> {viewingOrder.address}</p>
                <p><strong>Payment Option:</strong> {viewingOrder.paymentMethod}</p>
                {viewingOrder.notes && <p><strong>Notes:</strong> {viewingOrder.notes}</p>}
              </div>

              {/* Fardar Courier Integration Status */}
              <div className="bg-red-50/70 border border-red-200/80 rounded-2xl p-3.5 sm:p-4 space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-bold text-red-950 text-xs flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-red-600 shrink-0" />
                    <span>Fardar Express Domestic (Client ID: 11203)</span>
                  </span>
                  {viewingOrder.waybillNumber ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-mono font-bold">
                      Waybill #{viewingOrder.waybillNumber}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                      Pending Pickup
                    </span>
                  )}
                </div>

                {viewingOrder.fardarDeliveryStatus && (
                  <div className="bg-white/90 rounded-xl p-3 border border-red-200 text-xs space-y-1">
                    <div className="flex items-center justify-between flex-wrap gap-1.5">
                      <span className="text-slate-500 font-medium">Live Delivery Status:</span>
                      <span className="font-bold text-red-900 bg-red-100/70 px-2.5 py-0.5 rounded-md">
                        {viewingOrder.fardarDeliveryStatus}
                      </span>
                    </div>
                    {viewingOrder.fardarLastUpdate && (
                      <div className="flex items-center justify-between flex-wrap gap-1 text-[11px] text-slate-400 pt-0.5">
                        <span>Callback Time:</span>
                        <span className="font-mono">{viewingOrder.fardarLastUpdate}</span>
                      </div>
                    )}
                  </div>
                )}

                {(!viewingOrder.waybillNumber || !viewingOrder.waybillNumber.startsWith('API')) && (
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      disabled={loadingPickupOrderId === viewingOrder.id}
                      onClick={async () => {
                        const res = await requestFardarPickup(viewingOrder.id);
                        if (res && res.success) {
                          setViewingOrder(prev => (prev ? { ...prev, waybillNumber: res.waybillNumber, trackingNumber: res.waybillNumber } : null));
                        }
                      }}
                      className="w-full py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      <Truck className={`w-3.5 h-3.5 shrink-0 ${loadingPickupOrderId === viewingOrder.id ? 'animate-bounce text-yellow-300' : ''}`} />
                      <span>{loadingPickupOrderId === viewingOrder.id ? 'Booking with Fardar API...' : 'Generate New Fardar Waybill (API)'}</span>
                    </button>

                    {viewingOrder.waybillNumber && (
                      <button
                        type="button"
                        disabled={loadingPickupOrderId === viewingOrder.id}
                        onClick={async () => {
                          const res = await requestFardarExistingPickup(viewingOrder.id, viewingOrder.waybillNumber);
                          if (res && res.success) {
                            setViewingOrder(prev => (prev ? { ...prev, waybillNumber: res.waybillNumber, trackingNumber: res.waybillNumber } : null));
                          }
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-all flex items-center justify-center gap-1.5 border border-slate-700 cursor-pointer disabled:opacity-50 shadow-2xs"
                        title="Dispatch using existing waybill endpoint (https://www.fdedomestic.com/api/parcel/existing_waybill_api_v1.php)"
                      >
                        <Barcode className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>Dispatch with Existing Waybill ({viewingOrder.waybillNumber})</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Products Table with Per-Product Selection for Partial / Restock Delivery */}
              {(() => {
                const items = viewingOrder.products || [];
                const undispatchedIndices = items
                  .map((p, idx) => (!['Dispatched', 'Shipped', 'Delivered'].includes(p.fulfillmentStatus) ? idx : -1))
                  .filter((idx) => idx !== -1);
                const selectedSubtotal = selectedItemIndices.reduce((sum, idx) => {
                  const p = items[idx];
                  return p ? sum + (Number(p.price) || 0) * Math.max(1, Number(p.qty) || 1) : sum;
                }, 0);
                const uncheckedPendingCount = undispatchedIndices.filter((idx) => !selectedItemIndices.includes(idx)).length;

                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Ordered Items — Select In-Stock to Deliver
                      </h4>
                      {undispatchedIndices.length > 0 && (
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setSelectedItemIndices(undispatchedIndices)}
                            className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-cyan-50 text-cyan-800 font-bold cursor-pointer"
                          >
                            Select Pending ({undispatchedIndices.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedItemIndices([])}
                            className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 font-semibold cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
                      {items.map((item, i) => {
                        const alreadyDispatched = ['Dispatched', 'Shipped', 'Delivered'].includes(item.fulfillmentStatus);
                        const isChecked = selectedItemIndices.includes(i);
                        const isPendingRestock = item.fulfillmentStatus === 'Pending Restock';

                        return (
                          <div
                            key={i}
                            onClick={() => !alreadyDispatched && handleToggleItemSelection(i)}
                            className={`p-3 flex justify-between items-start gap-3 transition-colors ${
                              alreadyDispatched
                                ? 'bg-emerald-50/40 cursor-default'
                                : isChecked
                                  ? 'bg-cyan-50/50 cursor-pointer'
                                  : 'bg-amber-50/40 hover:bg-amber-50/70 cursor-pointer'
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={alreadyDispatched ? true : isChecked}
                                disabled={alreadyDispatched}
                                onChange={() => {}}
                                className="mt-0.5 accent-cyan-600 shrink-0 cursor-pointer"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 break-words">{item.name}</p>
                                <p className="text-[11px] text-slate-400">
                                  Qty: {item.qty} × {formatPrice(item.price)}
                                </p>
                                <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                                  {alreadyDispatched ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                                      <Check className="w-3 h-3" />
                                      <span>
                                        Dispatched{item.waybillNumber ? ` • #${item.waybillNumber}` : ''}
                                      </span>
                                    </span>
                                  ) : isChecked ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800 border border-cyan-200 text-[10px] font-bold">
                                      Ready to Deliver Now
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                      <Clock className="w-3 h-3" />
                                      <span>{isPendingRestock ? 'Pending Restock (Send After Restock)' : 'Out of Stock — Hold Pending Restock'}</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <span className="font-bold text-slate-900 shrink-0">{formatPrice(item.price * item.qty)}</span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Split / Selected Items Delivery Action Box */}
                    {undispatchedIndices.length > 0 && (
                      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-800">
                            Selected for Dispatch: {selectedItemIndices.length} item{selectedItemIndices.length !== 1 ? 's' : ''} ({formatPrice(selectedSubtotal)})
                          </span>
                          {uncheckedPendingCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold">
                              {uncheckedPendingCount} held Pending Restock
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Uncheck any out-of-stock item above, then arrange delivery for available items. Unchecked items automatically stay marked <strong>Pending Restock</strong> to send later.
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={isArrangingDelivery || selectedItemIndices.length === 0}
                            onClick={() => handleArrangeSelectedDelivery('fardar_api')}
                            className="py-2 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                          >
                            <Truck className="w-3.5 h-3.5 shrink-0" />
                            <span>{isArrangingDelivery ? 'Booking...' : 'Send Selected via Fardar API'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isArrangingDelivery || selectedItemIndices.length === 0}
                            onClick={() => handleArrangeSelectedDelivery('local')}
                            className="py-2 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{isArrangingDelivery ? 'Saving...' : 'Arrange Selected (Store Waybill)'}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Dispatched Batches List (if split shipments exist) */}
                    {Array.isArray(viewingOrder.shipments) && viewingOrder.shipments.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <h5 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Dispatched Parcel Batches ({viewingOrder.shipments.length})
                        </h5>
                        <div className="space-y-2">
                          {viewingOrder.shipments.map((batch, bIdx) => (
                            <div
                              key={batch.shipmentId || bIdx}
                              className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200/80 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-emerald-950">Parcel #{bIdx + 1}</span>
                                  <span className="px-2 py-0.5 rounded bg-white border border-emerald-200 font-mono text-[10px] font-bold text-emerald-800">
                                    Waybill #{batch.waybillNumber}
                                  </span>
                                  <span className="text-[11px] font-bold text-slate-700">
                                    {formatPrice(batch.parcelTotal)}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                                  {(batch.items || []).map(it => `${it.name} (x${it.qty})`).join(', ')}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const targetBatchOrder = {
                                    ...viewingOrder,
                                    products: batch.items,
                                    waybillNumber: batch.waybillNumber,
                                    trackingNumber: batch.waybillNumber,
                                    total: batch.parcelTotal
                                  };
                                  setViewingOrder(null);
                                  setWaybillOrder(targetBatchOrder);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[10px] inline-flex items-center gap-1 shrink-0 cursor-pointer self-start sm:self-auto"
                              >
                                <Printer className="w-3 h-3 text-cyan-400" />
                                <span>Print Parcel Label</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-2 flex justify-between text-sm font-extrabold text-slate-900 border-t border-slate-100">
                      <span>Full Order Total:</span>
                      <span className="text-cyan-700">{formatPrice(viewingOrder.total)}</span>
                    </div>
                  </div>
                );
              })()}

              {/* Quick Waybill Button inside Details */}
              <button
                type="button"
                onClick={() => {
                  const target = viewingOrder;
                  setViewingOrder(null);
                  setWaybillOrder(target);
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>Open & Print Official Shipping Label (Waybill)</span>
              </button>

              {/* Admin Management Actions: Edit & Delete */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    const target = viewingOrder;
                    setViewingOrder(null);
                    handleOpenEdit(target);
                  }}
                  className="py-2.5 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Edit className="w-4 h-4 text-amber-700" />
                  <span>Edit Order Details</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteOrder(viewingOrder)}
                  disabled={isDeleting}
                  className="py-2.5 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  title="Delete this order permanently"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{isDeleting ? 'Deleting...' : 'Delete Order'}</span>
                </button>
              </div>
            </div>

            {/* Pinned Footer Actions */}
            <div className="flex flex-col sm:flex-row gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/80 shrink-0">
              <a
                href={`https://wa.me/${String(viewingOrder.phone || '').replace(/\D/g, '')}?text=Hello%20${encodeURIComponent(viewingOrder.customer || '')},%20this%20is%20HAVEITALL%20regarding%20your%20order%20${viewingOrder.id}.`}
                target="_blank"
                rel="noreferrer"
                className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs"
              >
                <MessageSquare className="w-4 h-4" />
                <span>WhatsApp Customer</span>
              </a>
              <button
                type="button"
                onClick={() => setViewingOrder(null)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Order Modal */}
      {editingOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setEditingOrder(null)}
        >
          <div
            className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 w-full max-w-xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-amber-100 text-amber-800 rounded-xl">
                  <Edit className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-slate-900">
                    Edit Order: {editingOrder.id}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Modify customer details, delivery destination, amounts, status or waybill
                  </p>
                </div>
              </div>
              <button onClick={() => setEditingOrder(null)} className="p-1 hover:bg-slate-100 rounded-lg cursor-pointer">
                <X className="w-5 h-5 text-slate-400 hover:text-slate-700" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    value={editFormData.customer}
                    onChange={e => setEditFormData({ ...editFormData, customer: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="text"
                    value={editFormData.phone}
                    onChange={e => setEditFormData({ ...editFormData, phone: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 font-mono"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Customer Email
                  </label>
                  <input
                    type="email"
                    value={editFormData.email}
                    onChange={e => setEditFormData({ ...editFormData, email: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
                    placeholder="e.g. customer@example.com"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    City / Town (Fardar Network) *
                  </label>
                  <select
                    value={editFormData.city}
                    onChange={e => setEditFormData({ ...editFormData, city: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 bg-white font-medium cursor-pointer"
                    required
                  >
                    <option value="">-- Select Fardar City --</option>
                    {Object.entries(FARDAR_CITIES_BY_DISTRICT).map(([district, cities]) => (
                      <optgroup key={district} label={`📍 ${district} District`}>
                        {cities.map((city) => (
                          <option key={city} value={city}>
                            {city}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Delivery Address *
                  </label>
                  <textarea
                    rows={2}
                    value={editFormData.address}
                    onChange={e => setEditFormData({ ...editFormData, address: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
                    placeholder="Street address, house no, landmark"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={editFormData.paymentMethod}
                    onChange={e => setEditFormData({ ...editFormData, paymentMethod: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 bg-white"
                  >
                    <option value="Cash on Delivery">Cash on Delivery (COD)</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="WhatsApp Order">WhatsApp Order</option>
                    <option value="Card Payment">Card Payment</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Order Status
                  </label>
                  <select
                    value={editFormData.status}
                    onChange={e => setEditFormData({ ...editFormData, status: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 bg-white font-semibold"
                  >
                    <option value="Payment Review">Payment Review</option>
                    <option value="Processing">Processing</option>
                    <option value="Partially Shipped">Partially Shipped</option>
                    <option value="Shipped">Shipped</option>
                    <option value="Delivered">Delivered</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Total Amount (LKR) *
                  </label>
                  <input
                    type="number"
                    value={editFormData.total}
                    onChange={e => setEditFormData({ ...editFormData, total: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 font-bold text-cyan-900"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Waybill / Tracking Number
                  </label>
                  <input
                    type="text"
                    value={editFormData.waybillNumber}
                    onChange={e => setEditFormData({ ...editFormData, waybillNumber: e.target.value, trackingNumber: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 font-mono"
                    placeholder="e.g. API5834515 or 18666233"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Order Notes / Special Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={editFormData.notes}
                    onChange={e => setEditFormData({ ...editFormData, notes: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
                    placeholder="Optional notes or delivery instructions"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSavingEdit ? 'Saving Changes...' : 'Save Order Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Official Shipping Waybill Modal */}
      {waybillOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setWaybillOrder(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <ShippingWaybill
              order={waybillOrder}
              onClose={() => setWaybillOrder(null)}
              showAdminControls={true}
              onUpdateStatus={(orderId, status) => {
                updateOrderStatus(orderId, status);
                setWaybillOrder(prev => (prev ? { ...prev, status } : null));
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
