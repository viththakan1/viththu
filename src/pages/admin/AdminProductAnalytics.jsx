import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import {
  buildProductAnalyticsRows,
  buildProductOrderHistory,
  groupOrderHistoryByDate
} from '../../utils/productAnalyticsHelpers';
import {
  BarChart2,
  Eye,
  ShoppingBag,
  Users,
  Calendar,
  Search,
  RefreshCw,
  Download,
  Package,
  TrendingUp,
  ArrowUpDown,
  Phone,
  Mail,
  MapPin,
  ExternalLink,
  X
} from 'lucide-react';

const formatDisplayDate = (isoDate) => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return isoDate || 'Unknown Date';
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-LK', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};

const getTodayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const getOffsetIso = (daysAgo) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const getStatusBadgeClass = (status) => {
  switch (status) {
    case 'Delivered':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'Shipped':
      return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'Processing':
      return 'bg-cyan-100 text-cyan-800 border-cyan-200';
    case 'Payment Review':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'Cancelled':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-800 border-slate-200';
  }
};

export const AdminProductAnalytics = () => {
  const {
    products = [],
    orders = [],
    categories = [],
    refreshOrders,
    refreshStoreData,
    formatPrice,
    showToast
  } = useStore();

  const [searchParams, setSearchParams] = useSearchParams();
  const initialProductId = searchParams.get('productId') || 'all';

  const [productSearch, setProductSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortBy, setSortBy] = useState('views_desc');

  const [selectedProductId, setSelectedProductId] = useState(initialProductId);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [customerSearch, setCustomerSearch] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const historySectionRef = useRef(null);

  useEffect(() => {
    if (typeof refreshOrders === 'function') {
      refreshOrders();
    }
    if (typeof refreshStoreData === 'function') {
      refreshStoreData({ silent: true });
    }
  }, [refreshOrders, refreshStoreData]);

  useEffect(() => {
    const paramId = searchParams.get('productId');
    if (paramId) {
      setSelectedProductId(paramId);
    }
  }, [searchParams]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        typeof refreshStoreData === 'function' ? refreshStoreData({ silent: true }) : Promise.resolve(),
        typeof refreshOrders === 'function' ? refreshOrders() : Promise.resolve()
      ]);
      showToast('Latest product views & customer orders synced!', 'success');
    } catch {
      showToast('Failed to sync live analytics data', 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  const analyticsRows = useMemo(
    () => buildProductAnalyticsRows(products, orders),
    [products, orders]
  );

  const totalCatalogViews = useMemo(
    () => analyticsRows.reduce((sum, row) => sum + row.views, 0),
    [analyticsRows]
  );

  const totalUnitsSold = useMemo(
    () => analyticsRows.reduce((sum, row) => sum + row.unitsOrdered, 0),
    [analyticsRows]
  );

  const mostViewedRow = useMemo(() => {
    if (analyticsRows.length === 0) return null;
    return [...analyticsRows].sort((a, b) => b.views - a.views)[0];
  }, [analyticsRows]);

  const topOrderedRow = useMemo(() => {
    if (analyticsRows.length === 0) return null;
    return [...analyticsRows].sort((a, b) => b.unitsOrdered - a.unitsOrdered)[0];
  }, [analyticsRows]);

  const filteredProductRows = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const list = analyticsRows.filter((row) => {
      const p = row.product;
      if (categoryFilter !== 'All') {
        const subCats = Array.isArray(p.subCategories) ? p.subCategories : [];
        const matchesCat =
          (p.category || '').toLowerCase() === categoryFilter.toLowerCase() ||
          subCats.some((sc) => sc.toLowerCase() === categoryFilter.toLowerCase());
        if (!matchesCat) return false;
      }
      if (!q) return true;
      const hay = `${p.name || ''} ${p.brand || ''} ${p.category || ''} ${p.barcode || ''} ${p.id || ''}`.toLowerCase();
      return hay.includes(q);
    });

    list.sort((a, b) => {
      switch (sortBy) {
        case 'views_asc':
          return a.views - b.views;
        case 'orders_desc':
          return b.unitsOrdered - a.unitsOrdered || b.orderCount - a.orderCount;
        case 'revenue_desc':
          return b.revenue - a.revenue;
        case 'name_asc':
          return String(a.product?.name || '').localeCompare(String(b.product?.name || ''));
        case 'views_desc':
        default:
          return b.views - a.views || b.unitsOrdered - a.unitsOrdered;
      }
    });

    return list;
  }, [analyticsRows, productSearch, categoryFilter, sortBy]);

  const selectedProduct = useMemo(() => {
    if (!selectedProductId || selectedProductId === 'all') return null;
    return products.find(
      (p) => String(p.id) === String(selectedProductId) || String(p._id) === String(selectedProductId)
    ) || null;
  }, [products, selectedProductId]);

  const selectedProductMetrics = useMemo(() => {
    if (!selectedProduct) return null;
    return analyticsRows.find((r) => String(r.id) === String(selectedProduct.id || selectedProduct._id)) || null;
  }, [analyticsRows, selectedProduct]);

  const orderHistoryEntries = useMemo(
    () =>
      buildProductOrderHistory(orders, selectedProduct, {
        fromDate,
        toDate,
        statusFilter,
        customerQuery: customerSearch
      }),
    [orders, selectedProduct, fromDate, toDate, statusFilter, customerSearch]
  );

  const groupedByDate = useMemo(
    () => groupOrderHistoryByDate(orderHistoryEntries),
    [orderHistoryEntries]
  );

  const historySummary = useMemo(() => {
    const orderIds = new Set();
    const customers = new Set();
    let totalQty = 0;
    let totalRevenue = 0;

    for (const entry of orderHistoryEntries) {
      orderIds.add(entry.orderId);
      customers.add(String(entry.phone || entry.email || entry.customerName || entry.orderId).toLowerCase());
      totalQty += entry.qty;
      totalRevenue += entry.lineTotal;
    }

    return {
      orderCount: orderIds.size,
      customerCount: customers.size,
      totalQty,
      totalRevenue
    };
  }, [orderHistoryEntries]);

  const handleSelectProduct = (prodId) => {
    const nextId = prodId ? String(prodId) : 'all';
    setSelectedProductId(nextId);
    if (nextId === 'all') {
      searchParams.delete('productId');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ productId: nextId }, { replace: true });
      setTimeout(() => {
        historySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const applyDatePreset = (preset) => {
    const today = getTodayIso();
    if (preset === 'all') {
      setFromDate('');
      setToDate('');
    } else if (preset === 'today') {
      setFromDate(today);
      setToDate(today);
    } else if (preset === '7d') {
      setFromDate(getOffsetIso(6));
      setToDate(today);
    } else if (preset === '30d') {
      setFromDate(getOffsetIso(29));
      setToDate(today);
    } else if (preset === 'month') {
      setFromDate(`${today.slice(0, 7)}-01`);
      setToDate(today);
    }
  };

  const handleExportCsv = () => {
    if (orderHistoryEntries.length === 0) {
      showToast('No customer orders in the current filter to export.', 'error');
      return;
    }
    const headers = [
      'Order Date',
      'Order ID',
      'Product Item',
      'Variant',
      'Qty',
      'Unit Price',
      'Line Total',
      'Customer Name',
      'Phone',
      'Email',
      'City',
      'Address',
      'Payment Method',
      'Status'
    ];
    const esc = (val) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };
    const rows = orderHistoryEntries.map((e) => [
      esc(e.orderDate),
      esc(e.orderId),
      esc(e.itemName),
      esc(e.variantLabel),
      esc(e.qty),
      esc(e.unitPrice),
      esc(e.lineTotal),
      esc(e.customerName),
      esc(e.phone),
      esc(e.email),
      esc(e.city),
      esc(e.address),
      esc(e.paymentMethod),
      esc(e.status)
    ].join(','));

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const label = selectedProduct ? selectedProduct.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() : 'all-products';
    link.download = `product-orders-${label}-${getTodayIso()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Customer order report downloaded!', 'success');
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-slate-900 flex items-center gap-2.5">
            <BarChart2 className="w-7 h-7 text-cyan-600" />
            <span>Product Views & Date-wise Customer Orders</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            See how many customers viewed each product and inspect every customer who ordered a selected item by date.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-cyan-300 text-slate-700 font-bold text-xs shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-cyan-600 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Syncing...' : 'Sync Live Data'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>Export Orders CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Product Views</span>
            <div className="w-8 h-8 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center">
              <Eye className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-900">{totalCatalogViews.toLocaleString()}</p>
          <p className="text-[11px] text-slate-500 truncate">
            {mostViewedRow
              ? `Top viewed: ${mostViewedRow.product?.name} (${mostViewedRow.views})`
              : 'Waiting for storefront views'}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Units Ordered</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-900">{totalUnitsSold.toLocaleString()}</p>
          <p className="text-[11px] text-slate-500 truncate">
            {topOrderedRow
              ? `Best seller: ${topOrderedRow.product?.name} (${topOrderedRow.unitsOrdered} pcs)`
              : 'Across all recorded orders'}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Tracked Products</span>
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-900">{products.length}</p>
          <p className="text-[11px] text-slate-500">
            {analyticsRows.filter((r) => r.views > 0).length} viewed • {analyticsRows.filter((r) => r.orderCount > 0).length} ordered
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {selectedProduct ? 'Selected Item Buyers' : 'Filtered Buyers'}
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-900">{historySummary.customerCount}</p>
          <p className="text-[11px] text-slate-500">
            {historySummary.orderCount} orders • {historySummary.totalQty} units
          </p>
        </div>
      </div>

      {/* SECTION A: Product Views & Sales Overview */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-bold text-slate-900 flex items-center gap-2">
              <Eye className="w-4 h-4 text-cyan-600" />
              <span>Product Views & Customer Order Summary</span>
            </h2>
            <p className="text-[11px] text-slate-500">
              Click any product row to view its date-wise customer order history below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search product or brand..."
                className="pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-cyan-500 w-52"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-cyan-500"
            >
              <option value="All">All Categories</option>
              {categories.map((c) => (
                <option key={c.id || c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-cyan-500 font-medium"
              >
                <option value="views_desc">Most Viewed First</option>
                <option value="orders_desc">Most Ordered First</option>
                <option value="revenue_desc">Highest Revenue</option>
                <option value="views_asc">Least Viewed First</option>
                <option value="name_asc">Product Name (A-Z)</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-100">
              <tr className="text-slate-400 uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Customer Views</th>
                <th className="py-3 px-4">Orders</th>
                <th className="py-3 px-4">Customers</th>
                <th className="py-3 px-4">Units Ordered</th>
                <th className="py-3 px-4">Sales Value</th>
                <th className="py-3 px-4">Last Order Date</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredProductRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    No products match your search or category filter.
                  </td>
                </tr>
              ) : (
                filteredProductRows.map((row) => {
                  const p = row.product;
                  const isSelected = selectedProduct && String(selectedProduct.id) === String(p.id);
                  return (
                    <tr
                      key={row.id}
                      onClick={() => handleSelectProduct(p.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-cyan-50/70' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={p.image}
                            alt={p.name}
                            className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate max-w-[230px]">{p.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {p.brand || 'HAVEITALL'} • {p.category}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-200 font-bold">
                          <Eye className="w-3.5 h-3.5 text-cyan-600" />
                          <span>{row.views.toLocaleString()}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold">{row.orderCount}</td>
                      <td className="py-3 px-4 font-semibold">{row.uniqueCustomerCount}</td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900">{row.unitsOrdered}</span>
                        <span className="text-slate-400 ml-1">pcs</span>
                      </td>
                      <td className="py-3 px-4 font-bold text-emerald-700">{formatPrice(row.revenue)}</td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                        {row.lastOrderedDate || 'No orders yet'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectProduct(p.id);
                          }}
                          className={`px-3 py-1.5 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-cyan-600 text-white'
                              : 'bg-slate-100 hover:bg-cyan-600 text-slate-700 hover:text-white'
                          }`}
                        >
                          {isSelected ? 'Selected' : 'View Buyers'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECTION B: Product-wise & Date-wise Customer Order History */}
      <div
        ref={historySectionRef}
        className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden"
      >
        <div className="p-5 sm:p-6 border-b border-slate-100 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-cyan-600" />
                <span>Product-wise & Date-wise Customer Orders</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select any product and optional date range to inspect past customer orders chronologically.
              </p>
            </div>

            {selectedProduct && (
              <button
                type="button"
                onClick={() => handleSelectProduct('all')}
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-rose-600 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-rose-200 cursor-pointer self-start sm:self-auto"
              >
                <X className="w-3.5 h-3.5" />
                <span>Show All Products</span>
              </button>
            )}
          </div>

          {/* Filter Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Select Product
              </label>
              <select
                value={selectedProduct ? selectedProduct.id : 'all'}
                onChange={(e) => handleSelectProduct(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-semibold text-slate-800 focus:outline-none focus:border-cyan-500"
              >
                <option value="all">All Products ({products.length})</option>
                {products
                  .slice()
                  .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {Number(p.views) || 0} views
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                From Date
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                To Date
              </label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Order Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-cyan-500"
              >
                <option value="All">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Payment Review">Payment Review</option>
                <option value="Processing">Processing</option>
                <option value="Shipped">Shipped</option>
                <option value="Delivered">Delivered</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          {/* Quick Date Range Presets + Customer Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">Quick Dates:</span>
              {[
                { key: 'all', label: 'All Time' },
                { key: 'today', label: 'Today' },
                { key: '7d', label: 'Last 7 Days' },
                { key: '30d', label: 'Last 30 Days' },
                { key: 'month', label: 'This Month' }
              ].map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => applyDatePreset(preset.key)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 hover:border-cyan-400 hover:bg-cyan-50 text-[11px] font-semibold text-slate-700 transition-colors cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Filter customer name, phone, city..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-cyan-500 w-full sm:w-64"
              />
            </div>
          </div>

          {/* Selected Product Banner */}
          {selectedProduct && (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-cyan-50/80 via-slate-50 to-white border border-cyan-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <img
                  src={selectedProduct.image}
                  alt={selectedProduct.name}
                  className="w-14 h-14 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
                />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-heading text-base font-bold text-slate-900">
                      {selectedProduct.name}
                    </h3>
                    <Link
                      to={`/product/${selectedProduct.slug || selectedProduct.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-cyan-700 hover:underline inline-flex items-center gap-1 font-semibold"
                    >
                      <span>View Live</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedProduct.brand || 'HAVEITALL'} • {selectedProduct.category} • Price: {formatPrice(selectedProduct.price)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 flex-wrap text-xs">
                <div className="px-3 py-1.5 rounded-xl bg-white border border-cyan-200 shadow-2xs">
                  <span className="text-[10px] text-slate-400 block uppercase font-bold">Customer Views</span>
                  <span className="font-extrabold text-cyan-700 flex items-center gap-1 text-sm">
                    <Eye className="w-3.5 h-3.5" />
                    {Number(selectedProductMetrics?.views ?? selectedProduct.views ?? 0).toLocaleString()}
                  </span>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 shadow-2xs">
                  <span className="text-[10px] text-slate-400 block uppercase font-bold">Filtered Buyers</span>
                  <span className="font-extrabold text-slate-900 text-sm">
                    {historySummary.customerCount} ({historySummary.orderCount} orders)
                  </span>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 shadow-2xs">
                  <span className="text-[10px] text-slate-400 block uppercase font-bold">Qty & Sales</span>
                  <span className="font-extrabold text-emerald-700 text-sm">
                    {historySummary.totalQty} pcs • {formatPrice(historySummary.totalRevenue)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Date-wise Grouped Customer Order History */}
        <div className="p-5 sm:p-6 space-y-6">
          {groupedByDate.length === 0 ? (
            <div className="py-12 text-center space-y-2 text-slate-400">
              <TrendingUp className="w-8 h-8 mx-auto text-slate-300" />
              <p className="text-sm font-semibold text-slate-600">
                No past customer orders found for {selectedProduct ? `"${selectedProduct.name}"` : 'this selection'}.
              </p>
              <p className="text-xs text-slate-400">
                Try clearing the date range, status filter, or selecting another product above.
              </p>
            </div>
          ) : (
            groupedByDate.map((group) => (
              <div key={group.date} className="rounded-2xl border border-slate-200/80 overflow-hidden">
                {/* Date Group Header */}
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-cyan-700" />
                    <span className="font-bold text-slate-900 text-xs sm:text-sm">
                      {formatDisplayDate(group.date)}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">({group.date})</span>
                  </div>

                  <div className="flex items-center gap-3 text-[11px] font-bold">
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                      {group.customerCount} Customer{group.customerCount !== 1 ? 's' : ''}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-cyan-50 border border-cyan-200 text-cyan-800">
                      {group.totalQty} Unit{group.totalQty !== 1 ? 's' : ''}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800">
                      {formatPrice(group.totalRevenue)}
                    </span>
                  </div>
                </div>

                {/* Orders Table under that Date */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-white border-b border-slate-100 text-slate-400 uppercase tracking-wider text-[10px] font-bold">
                        <th className="py-2.5 px-4">Order ID</th>
                        <th className="py-2.5 px-4">Customer Details</th>
                        <th className="py-2.5 px-4">Delivery Location</th>
                        <th className="py-2.5 px-4">Item Ordered</th>
                        <th className="py-2.5 px-4">Qty</th>
                        <th className="py-2.5 px-4">Line Total</th>
                        <th className="py-2.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {group.records.map((rec) => (
                        <tr key={rec.entryKey} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4 font-mono font-bold text-cyan-800 whitespace-nowrap">
                            {rec.orderId}
                            {rec.createdAt && (
                              <span className="block text-[10px] font-sans font-normal text-slate-400">
                                {new Date(rec.createdAt).toLocaleTimeString('en-LK', {
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">{rec.customerName}</p>
                            <div className="flex flex-col gap-0.5 text-[11px] text-slate-500 mt-0.5">
                              {rec.phone && rec.phone !== '-' && (
                                <span className="inline-flex items-center gap-1 font-mono">
                                  <Phone className="w-3 h-3 text-slate-400" />
                                  {rec.phone}
                                </span>
                              )}
                              {rec.email && (
                                <span className="inline-flex items-center gap-1">
                                  <Mail className="w-3 h-3 text-slate-400" />
                                  {rec.email}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 max-w-[220px]">
                            {rec.city && (
                              <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                                <MapPin className="w-3 h-3 text-cyan-600 shrink-0" />
                                {rec.city}
                              </span>
                            )}
                            {rec.address && (
                              <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">
                                {rec.address}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-800 max-w-[220px] truncate">
                              {rec.itemName}
                            </p>
                            {rec.variantLabel && (
                              <span className="inline-block text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded mt-0.5">
                                {rec.variantLabel}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                            {rec.qty} pcs
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="font-bold text-slate-900">{formatPrice(rec.lineTotal)}</span>
                            <span className="block text-[10px] text-slate-400">{rec.paymentMethod}</span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadgeClass(rec.status)}`}>
                              {rec.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
