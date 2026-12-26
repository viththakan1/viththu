import React, { useState, useEffect } from 'react';
import { useStore } from '../../context/StoreContext';
import { ShippingWaybill } from '../../components/common/ShippingWaybill';
import { FARDAR_CITIES_BY_DISTRICT, ALL_FARDAR_CITIES } from '../../utils/fardarCities';
import { buildCustomerOrderWhatsAppUrl } from '../../utils/whatsappHelpers';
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
  Edit,
  Download
} from 'lucide-react';

export const AdminOrders = () => {
  const {
    orders,
    products,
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
    showToast
  } = useStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [viewingOrder, setViewingOrder] = useState(null);
  const [waybillOrder, setWaybillOrder] = useState(null);
  const [loadingPickupOrderId, setLoadingPickupOrderId] = useState(null);
  const [editingOrder, setEditingOrder] = useState(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    refreshOrders?.();
  }, []);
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

  const remainingStickers = Math.max(0, Number(endNo) - Number(currentNo) + 1);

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

  const handleExportOrdersCsv = () => {
    const rowsToExport = filtered.length > 0 ? filtered : orders;
    if (!rowsToExport || rowsToExport.length === 0) return;

    const productLookup = new Map();
    if (Array.isArray(products)) {
      for (const p of products) {
        if (!p) continue;
        const pName = p.name || p.title || '';
        if (p.id && pName) productLookup.set(String(p.id), pName);
        if (p._id && pName) productLookup.set(String(p._id), pName);
      }
    }

    const resolveItemName = (it) => {
      if (!it) return 'Item';
      if (it.name && String(it.name).trim()) return String(it.name).trim();
      if (it.title && String(it.title).trim()) return String(it.title).trim();
      if (it.productName && String(it.productName).trim()) return String(it.productName).trim();
      const byId = it.id ? productLookup.get(String(it.id)) : '';
      return byId || String(it.id || 'Item');
    };

    const escapeCsv = (val) => {
      if (val === null || val === undefined) return '';
      const str = String(val);
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'Order ID',
      'Date',
      'Created At',
      'Delivered At',
      'Status',
      'Payment Method',
      'Payment Receipt URL',
      'Customer Name',
      'User ID',
      'Customer ID',
      'Phone',
      'Telephone 1',
      'Telephone 2',
      'Email',
      'Customer Email',
      'Address',
      'City',
      'Postal Code',
      'Notes',
      'Subtotal (LKR)',
      'Discount (LKR)',
      'Coupon Code',
      'Shipping (LKR)',
      'Total (LKR)',
      'Waybill Number',
      'Tracking Number',
      'Courier Partner',
      'Dropshipper ID',
      'Vendor ID',
      'Product Names',
      'Items Count',
      'Items Summary',
      'Items JSON',
      'Shipments Count',
      'Shipments Summary',
      'Shipments JSON',
      'Status History'
    ];

    const csvRows = [headers.map(escapeCsv).join(',')];

    for (const o of rowsToExport) {
      const items = Array.isArray(o.items) ? o.items : [];
      const shipments = Array.isArray(o.shipments) ? o.shipments : [];
      const history = Array.isArray(o.statusHistory) ? o.statusHistory : [];

      const productNames = items
        .map((it) => `${resolveItemName(it)} (x${it.qty || 1})`)
        .join(', ');

      const itemsSummary = items
        .map((it) => {
          const itemName = resolveItemName(it);
          const variant = [it.color, it.size].filter(Boolean).join('/');
          const status = it.fulfillmentStatus ? ` [${it.fulfillmentStatus}]` : '';
          const wb = it.waybillNumber ? ` (WB:${it.waybillNumber})` : '';
          return `${itemName}${variant ? ` (${variant})` : ''} x${it.qty || 1} @ ${it.price ?? ''}${status}${wb}`;
        })
        .join(' | ');

      const shipmentsSummary = shipments
        .map((s) => `${s.shipmentId || ''}: ${s.courierPartner || ''} WB:${s.waybillNumber || ''} TRK:${s.trackingNumber || ''} [${s.status || ''}] Total:${s.parcelTotal ?? 0}`)
        .join(' | ');

      const historySummary = history
        .map((h) => `${h.timestamp || ''}: ${h.status || ''}${h.note ? ` (${h.note})` : ''}`)
        .join(' | ');

      const row = [
        o.id || o._id || '',
        o.date || '',
        o.createdAt || '',
        o.deliveredAt || '',
        o.status || '',
        o.paymentMethod || '',
        o.paymentReceiptUrl || '',
        o.customer || '',
        o.userId || '',
        o.customerId || '',
        o.phone || '',
        o.telephone1 || '',
        o.telephone2 || '',
        o.email || '',
        o.customerEmail || '',
        o.address || '',
        o.city || '',
        o.postalCode || '',
        o.notes || '',
        o.subtotal ?? '',
        o.discount ?? 0,
        o.couponCode || '',
        o.shipping ?? 0,
        o.total ?? '',
        o.waybillNumber || '',
        o.trackingNumber || '',
        o.courierPartner || '',
        o.dropshipperId || '',
        o.vendorId || '',
        productNames,
        items.length,
        itemsSummary,
        JSON.stringify(items),
        shipments.length,
        shipmentsSummary,
        JSON.stringify(shipments),
        historySummary
      ];

      csvRows.push(row.map(escapeCsv).join(','));
    }

    const blob = new Blob(['\uFEFF' + csvRows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `haveitall-orders-full-${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportOrdersHtml = () => {
    const rowsToExport = filtered.length > 0 ? filtered : orders;
    if (!rowsToExport || rowsToExport.length === 0) return;

    const productLookup = new Map();
    if (Array.isArray(products)) {
      for (const p of products) {
        if (!p) continue;
        const pName = p.name || p.title || '';
        if (p.id && pName) productLookup.set(String(p.id), pName);
        if (p._id && pName) productLookup.set(String(p._id), pName);
      }
    }

    const resolveItemName = (it) => {
      if (!it) return 'Item';
      if (it.name && String(it.name).trim()) return String(it.name).trim();
      if (it.title && String(it.title).trim()) return String(it.title).trim();
      if (it.productName && String(it.productName).trim()) return String(it.productName).trim();
      const byId = it.id ? productLookup.get(String(it.id)) : '';
      return byId || String(it.id || 'Item');
    };

    const normalizedOrders = rowsToExport.map((o) => {
      const rawItems = Array.isArray(o.items) && o.items.length > 0
        ? o.items
        : (Array.isArray(o.products) ? o.products : []);
      const resolvedItems = rawItems.map((it) => ({
        ...it,
        resolvedName: resolveItemName(it)
      }));
      return {
        ...o,
        resolvedItems
      };
    });

    const stamp = new Date().toISOString().slice(0, 10);
    const generatedAt = new Date().toLocaleString();
    const safeJson = JSON.stringify(normalizedOrders).replace(/</g, '\\u003c');

    const htmlDoc = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>HaveItAll.lk — Orders Backup (${stamp})</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #f8fafc; color: #0f172a; }
  .wrap { max-width: 1360px; margin: 0 auto; padding: 24px 16px; }
  .top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 18px; }
  h1 { margin: 0; font-size: 22px; font-weight: 800; }
  .sub { font-size: 12px; color: #64748b; margin-top: 4px; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 16px; }
  .stat { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px; }
  .stat-label { font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 700; }
  .stat-val { font-size: 20px; font-weight: 800; margin-top: 4px; color: #0f172a; }
  .controls { display: flex; flex-wrap: wrap; gap: 10px; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; margin-bottom: 16px; }
  .controls input, .controls select { padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13px; }
  .controls input { flex: 1; min-width: 240px; }
  .table-wrap { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; text-align: left; }
  th { background: #f1f5f9; color: #475569; font-weight: 700; text-transform: uppercase; font-size: 11px; padding: 10px 12px; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
  td { padding: 10px 12px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
  tbody tr { cursor: pointer; transition: background 0.12s; }
  tbody tr:hover { background: #ecfeff; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 700; }
  .badge { display: inline-block; padding: 3px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; background: #e2e8f0; color: #1e293b; white-space: nowrap; }
  .badge-Delivered { background: #d1fae5; color: #065f46; }
  .badge-Shipped { background: #dbeafe; color: #1e40af; }
  .badge-Processing { background: #cffafe; color: #155e75; }
  .badge-Payment { background: #fef3c7; color: #92400e; }
  .badge-Cancelled { background: #ffe4e6; color: #9f1239; }
  .modal-bg { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.6); display: none; align-items: center; justify-content: center; padding: 16px; z-index: 50; }
  .modal-bg.open { display: flex; }
  .modal { background: #fff; border-radius: 16px; max-width: 920px; width: 100%; max-height: 90vh; overflow-y: auto; box-shadow: 0 25px 50px rgba(0,0,0,0.25); }
  .modal-head { position: sticky; top: 0; background: #fff; border-bottom: 1px solid #e2e8f0; padding: 14px 20px; display: flex; justify-content: space-between; align-items: center; }
  .modal-body { padding: 20px; display: grid; gap: 16px; }
  .close-btn { border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 8px; padding: 6px 12px; font-weight: 700; cursor: pointer; }
  .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; }
  .card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; background: #f8fafc; }
  .card h3 { margin: 0 0 10px 0; font-size: 13px; text-transform: uppercase; color: #0e7490; letter-spacing: 0.04em; }
  .kv { display: grid; grid-template-columns: 130px 1fr; gap: 4px 8px; font-size: 12px; }
  .kv div:nth-child(odd) { color: #64748b; font-weight: 600; }
  .kv div:nth-child(even) { color: #0f172a; word-break: break-word; }
  pre { background: #0f172a; color: #e2e8f0; padding: 12px; border-radius: 10px; font-size: 11px; overflow: auto; max-height: 280px; }
</style>
</head>
<body>
<div class="wrap">
  <div class="top">
    <div>
      <h1>HaveItAll.lk — Complete Orders Backup</h1>
      <div class="sub">Exported on ${generatedAt} • Click any order row to view all details &amp; ordered products</div>
    </div>
  </div>
  <div class="stats" id="stats"></div>
  <div class="controls">
    <input id="q" type="text" placeholder="Search by Order ID, Customer Name, Phone, Email, City, Waybill, or Product Name..." />
    <select id="st">
      <option value="All">All Statuses</option>
      <option value="Payment Review">Payment Review</option>
      <option value="Processing">Processing</option>
      <option value="Partially Shipped">Partially Shipped</option>
      <option value="Shipped">Shipped</option>
      <option value="Delivered">Delivered</option>
      <option value="Cancelled">Cancelled</option>
    </select>
  </div>
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Order ID &amp; Date</th>
          <th>Customer</th>
          <th>Products Ordered</th>
          <th>Total (LKR)</th>
          <th>Payment</th>
          <th>Waybill</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody id="tbody"></tbody>
    </table>
  </div>
</div>

<div class="modal-bg" id="modalBg" onclick="if(event.target===this)closeModal()">
  <div class="modal">
    <div class="modal-head">
      <strong id="mTitle" style="font-size:16px;">Order Details</strong>
      <button class="close-btn" onclick="closeModal()">Close</button>
    </div>
    <div class="modal-body" id="mBody"></div>
  </div>
</div>

<script>
const ORDERS = ${safeJson};
const esc = (v) => String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const fmt = (n) => 'LKR ' + Number(n || 0).toLocaleString('en-LK');
const badgeCls = (s) => {
  if (!s) return 'badge';
  if (s.startsWith('Payment')) return 'badge badge-Payment';
  if (s === 'Delivered') return 'badge badge-Delivered';
  if (s === 'Shipped' || s === 'Partially Shipped') return 'badge badge-Shipped';
  if (s === 'Processing') return 'badge badge-Processing';
  if (s === 'Cancelled') return 'badge badge-Cancelled';
  return 'badge';
};

let filteredOrders = ORDERS;

function renderStats(list) {
  const rev = list.reduce((a, o) => a + Number(o.total || 0), 0);
  const delivered = list.filter(o => o.status === 'Delivered').length;
  const pending = list.filter(o => o.status === 'Processing' || o.status === 'Payment Review').length;
  document.getElementById('stats').innerHTML =
    '<div class="stat"><div class="stat-label">Showing Orders</div><div class="stat-val">' + list.length + '</div></div>' +
    '<div class="stat"><div class="stat-label">Total Value</div><div class="stat-val">' + fmt(rev) + '</div></div>' +
    '<div class="stat"><div class="stat-label">Delivered</div><div class="stat-val">' + delivered + '</div></div>' +
    '<div class="stat"><div class="stat-label">Processing / Review</div><div class="stat-val">' + pending + '</div></div>';
}

function renderTable() {
  const q = document.getElementById('q').value.trim().toLowerCase();
  const st = document.getElementById('st').value;
  filteredOrders = ORDERS.filter(o => {
    if (st !== 'All' && o.status !== st) return false;
    if (!q) return true;
    const itemText = (o.resolvedItems || []).map(i => (i.resolvedName || '') + ' ' + (i.id || '')).join(' ').toLowerCase();
    const hay = [o.id, o.customer, o.phone, o.telephone1, o.telephone2, o.email, o.customerEmail, o.city, o.address, o.waybillNumber, o.trackingNumber, itemText].join(' ').toLowerCase();
    return hay.includes(q);
  });
  renderStats(filteredOrders);
  const tbody = document.getElementById('tbody');
  tbody.innerHTML = filteredOrders.map((o, idx) => {
    const prods = (o.resolvedItems || []).map(i => esc(i.resolvedName) + ' <strong>(x' + (i.qty || 1) + ')</strong>').join('<br/>');
    return '<tr onclick="openOrder(' + idx + ')">' +
      '<td><div class="mono">' + esc(o.id || o._id) + '</div><div style="color:#64748b;font-size:11px;">' + esc(o.date || o.createdAt || '') + '</div></td>' +
      '<td><strong>' + esc(o.customer) + '</strong><div style="color:#64748b;font-size:11px;">' + esc(o.phone || o.telephone1 || '') + '</div><div style="color:#64748b;font-size:11px;">' + esc(o.city || '') + '</div></td>' +
      '<td>' + (prods || '<span style="color:#94a3b8;">No items</span>') + '</td>' +
      '<td class="mono">' + fmt(o.total) + '</td>' +
      '<td>' + esc(o.paymentMethod || '') + '</td>' +
      '<td class="mono">' + esc(o.waybillNumber || '-') + '</td>' +
      '<td><span class="' + badgeCls(o.status) + '">' + esc(o.status || '') + '</span></td>' +
      '</tr>';
  }).join('');
}

function openOrder(idx) {
  const o = filteredOrders[idx];
  if (!o) return;
  document.getElementById('mTitle').textContent = 'Order ' + (o.id || o._id || '') + ' — ' + (o.customer || '');
  const items = o.resolvedItems || [];
  const shipments = Array.isArray(o.shipments) ? o.shipments : [];
  const history = Array.isArray(o.statusHistory) ? o.statusHistory : [];

  const itemsRows = items.map(it => {
    const variant = [it.color, it.size].filter(Boolean).join(' / ') || '-';
    const lineTotal = Number(it.price || 0) * Number(it.qty || 1);
    return '<tr>' +
      '<td><strong>' + esc(it.resolvedName) + '</strong><div style="color:#64748b;font-size:11px;">ID: ' + esc(it.id || '') + '</div></td>' +
      '<td>' + esc(variant) + '</td>' +
      '<td>' + esc(it.qty || 1) + '</td>' +
      '<td>' + fmt(it.price) + '</td>' +
      '<td class="mono">' + fmt(lineTotal) + '</td>' +
      '<td>' + esc(it.fulfillmentStatus || 'Pending') + (it.waybillNumber ? '<div style="font-size:11px;color:#0e7490;">WB: ' + esc(it.waybillNumber) + '</div>' : '') + '</td>' +
      '</tr>';
  }).join('');

  const shipmentsHtml = shipments.length ? '<div class="card"><h3>Shipments / Partial Deliveries (' + shipments.length + ')</h3>' +
    shipments.map(s => '<div style="padding:8px 0;border-bottom:1px solid #e2e8f0;font-size:12px;"><strong>' + esc(s.shipmentId) + '</strong> — ' + esc(s.courierPartner) + ' | WB: ' + esc(s.waybillNumber) + ' | TRK: ' + esc(s.trackingNumber) + ' | Status: ' + esc(s.status) + ' | Parcel Total: ' + fmt(s.parcelTotal) + '</div>').join('') +
    '</div>' : '';

  const historyHtml = history.length ? '<div class="card"><h3>Status History</h3>' +
    history.map(h => '<div style="padding:4px 0;font-size:12px;"><strong>' + esc(h.status) + '</strong> — ' + esc(h.timestamp) + (h.note ? ' (' + esc(h.note) + ')' : '') + '</div>').join('') +
    '</div>' : '';

  document.getElementById('mBody').innerHTML =
    '<div class="grid-2">' +
      '<div class="card"><h3>Customer &amp; Delivery</h3><div class="kv">' +
        '<div>Customer</div><div>' + esc(o.customer) + '</div>' +
        '<div>Phone</div><div>' + esc(o.phone) + '</div>' +
        '<div>Telephone 1</div><div>' + esc(o.telephone1) + '</div>' +
        '<div>Telephone 2</div><div>' + esc(o.telephone2) + '</div>' +
        '<div>Email</div><div>' + esc(o.email || o.customerEmail) + '</div>' +
        '<div>Address</div><div>' + esc(o.address) + '</div>' +
        '<div>City</div><div>' + esc(o.city) + '</div>' +
        '<div>Postal Code</div><div>' + esc(o.postalCode) + '</div>' +
        '<div>User / Cust ID</div><div>' + esc([o.userId, o.customerId].filter(Boolean).join(' / ')) + '</div>' +
        '<div>Notes</div><div>' + esc(o.notes) + '</div>' +
      '</div></div>' +
      '<div class="card"><h3>Order, Payment &amp; Courier</h3><div class="kv">' +
        '<div>Order ID</div><div class="mono">' + esc(o.id || o._id) + '</div>' +
        '<div>Date / Created</div><div>' + esc(o.date) + ' / ' + esc(o.createdAt) + '</div>' +
        '<div>Delivered At</div><div>' + esc(o.deliveredAt) + '</div>' +
        '<div>Status</div><div>' + esc(o.status) + '</div>' +
        '<div>Payment Method</div><div>' + esc(o.paymentMethod) + '</div>' +
        '<div>Receipt URL</div><div>' + (o.paymentReceiptUrl ? '<a href="' + esc(o.paymentReceiptUrl) + '" target="_blank">View Receipt</a>' : '-') + '</div>' +
        '<div>Subtotal</div><div>' + fmt(o.subtotal) + '</div>' +
        '<div>Discount</div><div>' + fmt(o.discount) + (o.couponCode ? ' (' + esc(o.couponCode) + ')' : '') + '</div>' +
        '<div>Shipping</div><div>' + fmt(o.shipping) + '</div>' +
        '<div>Total</div><div class="mono">' + fmt(o.total) + '</div>' +
        '<div>Courier</div><div>' + esc(o.courierPartner) + '</div>' +
        '<div>Waybill / TRK</div><div class="mono">' + esc(o.waybillNumber) + ' / ' + esc(o.trackingNumber) + '</div>' +
        '<div>Vendor / Drop ID</div><div>' + esc([o.vendorId, o.dropshipperId].filter(Boolean).join(' / ')) + '</div>' +
      '</div></div>' +
    '</div>' +
    '<div class="card"><h3>Ordered Products (' + items.length + ')</h3><div class="table-wrap"><table><thead><tr><th>Product</th><th>Variant</th><th>Qty</th><th>Unit Price</th><th>Line Total</th><th>Fulfillment</th></tr></thead><tbody>' + itemsRows + '</tbody></table></div></div>' +
    shipmentsHtml +
    historyHtml +
    '<details class="card"><summary style="cursor:pointer;font-weight:700;font-size:12px;">View Full Raw JSON Record</summary><pre>' + esc(JSON.stringify(o, null, 2)) + '</pre></details>';

  document.getElementById('modalBg').classList.add('open');
}

function closeModal() {
  document.getElementById('modalBg').classList.remove('open');
}

document.getElementById('q').addEventListener('input', renderTable);
document.getElementById('st').addEventListener('change', renderTable);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
renderTable();
</script>
</body>
</html>`;

    const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `haveitall-orders-backup-${stamp}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportOrdersHtml}
            disabled={orders.length === 0}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all inline-flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
            title="Export interactive offline HTML backup of all orders"
          >
            <FileText className="w-4 h-4 text-cyan-400" />
            <span>Export HTML Backup ({filtered.length})</span>
          </button>
          <button
            type="button"
            onClick={handleExportOrdersCsv}
            disabled={orders.length === 0}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all inline-flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
            title="Export all details of filtered orders to CSV"
          >
            <Download className="w-4 h-4" />
            <span>Export Orders ({filtered.length})</span>
          </button>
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

      {/* Orders Card List */}
      <div className="space-y-3">
        {filtered.map((order) => {
          const hasPendingRestock = Array.isArray(order.products) && order.products.some(p => p.fulfillmentStatus === 'Pending Restock');
          const isShipped = order.status === 'Shipped' && !hasPendingRestock;
          const isDelivered = order.status === 'Delivered' && !hasPendingRestock;
          const isDispatchedStatus = isShipped || isDelivered;
          const isCancelled = order.status === 'Cancelled';

          const cardTheme = isCancelled
            ? 'bg-slate-50 border-slate-300 border-l-slate-600'
            : isShipped
              ? 'bg-orange-50/90 border-orange-300 border-l-orange-600'
              : isDelivered
                ? 'bg-emerald-50/90 border-emerald-300 border-l-emerald-700'
                : 'bg-rose-50/90 border-rose-300 border-l-rose-700';

          const subTextTheme = isCancelled
            ? 'text-slate-500'
            : isShipped
              ? 'text-orange-700'
              : isDelivered
                ? 'text-emerald-700'
                : 'text-rose-700';

          const statusPillTheme = isCancelled
            ? 'bg-slate-200/80 border-slate-300 text-slate-800'
            : isShipped
              ? 'bg-orange-100 border-orange-300 text-orange-900'
              : isDelivered
                ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                : 'bg-rose-100 border-rose-300 text-rose-900';

          const formattedDateTime = (() => {
            if (order.createdAt) {
              const dt = new Date(order.createdAt);
              if (!Number.isNaN(dt.getTime())) {
                const ymd = dt.toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
                const hm = dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Colombo' });
                return `${ymd} • ${hm}`;
              }
            }
            return order.date || '';
          })();

          return (
            <div
              key={order.id}
              className={`rounded-2xl border border-l-[6px] px-4 sm:px-5 py-3.5 shadow-2xs transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${cardTheme}`}
            >
              {/* Left Columns: Order ID/Time, Customer/Phone, Amount/Payment, Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-6 flex-1 items-center">
                {/* 1. Order ID & Timestamp */}
                <div>
                  <p className="font-mono font-extrabold text-sm text-slate-900 leading-tight">{order.id}</p>
                  <p className={`text-[11px] font-medium mt-1 flex items-center gap-1 ${subTextTheme}`}>
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>{formattedDateTime}</span>
                  </p>
                </div>

                {/* 2. Customer & Phone */}
                <div>
                  <p className="font-bold text-sm text-slate-900 leading-tight">{order.customer}</p>
                  <p className={`text-xs font-medium mt-1 ${subTextTheme}`}>{order.phone}</p>
                </div>

                {/* 3. Total & Payment */}
                <div>
                  <p className="font-extrabold text-sm text-slate-900 leading-tight">{formatPrice(order.total)}</p>
                  <p className={`text-xs font-medium mt-1 ${subTextTheme}`}>{order.paymentMethod}</p>
                </div>

                {/* 4. Status Dropdown Pill */}
                <div className="flex flex-col items-start">
                  <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${statusPillTheme}`}>
                    {isDispatchedStatus ? (
                      <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <select
                      value={order.status}
                      onChange={(e) => updateOrderStatus(order.id, e.target.value)}
                      className="bg-transparent font-bold text-xs focus:outline-none cursor-pointer pr-1"
                    >
                      <option value="Payment Review">Payment Review</option>
                      <option value="Processing">Processing</option>
                      <option value="Partially Shipped">Partially Shipped</option>
                      <option value="Shipped">Shipped</option>
                      <option value="Delivered">Delivered</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </div>
                  <p className={`text-[11px] font-mono font-bold mt-1.5 flex items-center gap-1 ${subTextTheme}`}>
                    <Barcode className="w-3 h-3 shrink-0" />
                    <span>Fardar: {order.trackingNumber || order.waybillNumber || 'Not Assigned'}</span>
                  </p>
                  {hasPendingRestock && (
                    <span className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold shadow-2xs">
                      <Clock className="w-2.5 h-2.5" />
                      <span>
                        {order.products.filter(p => p.fulfillmentStatus === 'Pending Restock').length} Pending Restock
                      </span>
                    </span>
                  )}
                </div>
              </div>

              {/* Right Actions */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleFardarDispatch(order.id)}
                  disabled={loadingPickupOrderId === order.id}
                  className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-colors inline-flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50 ${
                    isShipped
                      ? 'bg-orange-500 text-white border border-orange-600 hover:bg-orange-600'
                      : isDelivered
                        ? 'bg-white text-emerald-900 border border-emerald-300 hover:bg-emerald-100/60'
                        : 'bg-red-600 text-white hover:bg-red-500'
                  }`}
                  title={isDispatchedStatus ? 'Order Shipped / Delivered via Fardar Express' : 'Request Fardar Express Pickup via Official API (11203)'}
                >
                  {isDispatchedStatus ? (
                    <CheckCircle className={`w-3.5 h-3.5 ${isShipped ? 'text-white' : 'text-emerald-700'}`} />
                  ) : (
                    <Truck className={`w-3.5 h-3.5 ${loadingPickupOrderId === order.id ? 'animate-bounce text-yellow-300' : ''}`} />
                  )}
                  <span>
                    {loadingPickupOrderId === order.id
                      ? 'Booking...'
                      : (isDispatchedStatus ? 'Fardar Sent' : 'Dispatch Fardar')}
                  </span>
                </button>

                <button
                  onClick={() => setWaybillOrder(order)}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 font-bold text-xs transition-colors inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  title="View & Print Courier Shipping Label (Waybill)"
                >
                  <Tag className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Waybill</span>
                </button>

                <span className="hidden sm:inline-block h-5 w-px bg-slate-300/80 mx-0.5" />

                <button
                  onClick={() => setViewingOrder(order)}
                  className="p-2 rounded-xl bg-white/80 hover:bg-white text-slate-700 border border-slate-300/80 transition-colors inline-flex items-center justify-center shadow-2xs cursor-pointer"
                  title="View Order Details"
                >
                  <Eye className="w-4 h-4" />
                </button>

                <button
                  onClick={() => handleOpenEdit(order)}
                  className="p-2 rounded-xl bg-white/80 hover:bg-white text-slate-700 border border-slate-300/80 transition-colors inline-flex items-center justify-center shadow-2xs cursor-pointer"
                  title="Edit Order Details"
                >
                  <Edit className="w-4 h-4" />
                </button>

                <button
                  onClick={() => handleDeleteOrder(order)}
                  disabled={isDeleting}
                  className="p-2 rounded-xl bg-white/80 hover:bg-rose-100 text-rose-600 border border-rose-300/80 transition-colors inline-flex items-center justify-center shadow-2xs cursor-pointer disabled:opacity-50"
                  title="Delete Order Permanently"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
      </div>

      {/* ========================================================================= */}
      {/* WAYBILL BARCODE STICKER SEQUENCE & SERIAL COUNTER MANAGER                  */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-gradient-to-br from-cyan-600 to-blue-700 text-white rounded-2xl shadow-md">
              <Barcode className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-heading text-lg font-bold text-slate-900">
                Waybill Barcode Sticker Sequence & Roll Sync
              </h3>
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

              {/* Ordered Items Checklist (Supports Partial Delivery / Pending Restock) */}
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
                const shouldSplitDispatch =
                  undispatchedIndices.length > 0 &&
                  selectedItemIndices.length > 0 &&
                  (uncheckedPendingCount > 0 || (Array.isArray(viewingOrder.shipments) && viewingOrder.shipments.length > 0));

                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Ordered Items
                      </h4>
                      {undispatchedIndices.length > 0 && (
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setSelectedItemIndices(undispatchedIndices)}
                            className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-cyan-50 text-cyan-800 font-bold cursor-pointer"
                          >
                            Select All ({undispatchedIndices.length})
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
                                      Ready to Deliver
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold">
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

                    {/* Split Delivery Save Button (Shown only when admin unchecks out-of-stock items or sends a restocked batch) */}
                    {shouldSplitDispatch && (
                      <button
                        type="button"
                        disabled={isArrangingDelivery}
                        onClick={async () => {
                          const isFirstBatch = !(Array.isArray(viewingOrder.shipments) && viewingOrder.shipments.length > 0);
                          const shippingExtra = isFirstBatch ? (Number(viewingOrder.shipping) || 0) : 0;
                          const discountSubtract = isFirstBatch ? (Number(viewingOrder.discount) || 0) : 0;
                          const parcelTotal = Math.max(0, selectedSubtotal + shippingExtra - discountSubtract);
                          setIsArrangingDelivery(true);
                          try {
                            const res = await arrangePartialDelivery(viewingOrder.id, {
                              selectedIndices: selectedItemIndices,
                              dispatchMethod: 'local',
                              parcelTotal
                            });
                            if (res?.success && res.order) {
                              setViewingOrder(res.order);
                            }
                          } finally {
                            setIsArrangingDelivery(false);
                          }
                        }}
                        className="w-full py-2.5 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle className="w-4 h-4 shrink-0" />
                        <span>
                          {isArrangingDelivery
                            ? 'Arranging Delivery...'
                            : `Arrange Delivery (${selectedItemIndices.length} Selected) & Hold Rest Pending`}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Pinned Footer Actions */}
            <div className="flex px-4 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/80 shrink-0">
              <a
                href={buildCustomerOrderWhatsAppUrl(viewingOrder, selectedItemIndices, formatPrice)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs"
              >
                <MessageSquare className="w-4 h-4" />
                <span>WhatsApp Customer</span>
              </a>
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
                    {editFormData.city && !ALL_FARDAR_CITIES.includes(editFormData.city) && (
                      <option value={editFormData.city}>{editFormData.city}</option>
                    )}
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
