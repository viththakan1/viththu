import React, { useState, useEffect, useMemo } from 'react';
import { useStore } from '../../context/StoreContext';
import { api } from '../../services/api';
import {
  Clock,
  Plus,
  Search,
  Trash2,
  Phone,
  User,
  Package,
  MessageCircle,
  X
} from 'lucide-react';

const STATUS_OPTIONS = ['Pending', 'Notified', 'Fulfilled', 'Cancelled'];

const STATUS_BADGE = {
  Pending: 'bg-amber-100 text-amber-800 border-amber-200',
  Notified: 'bg-cyan-100 text-cyan-800 border-cyan-200',
  Fulfilled: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Cancelled: 'bg-rose-100 text-rose-800 border-rose-200'
};

export const AdminPreOrders = () => {
  const { products, showToast } = useStore();
  const [preOrders, setPreOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [productQuery, setProductQuery] = useState('');
  const [formData, setFormData] = useState({
    customerName: '',
    customerPhone: '',
    products: [],
    notes: '',
    status: 'Pending'
  });

  const loadPreOrders = async () => {
    setLoading(true);
    try {
      const data = await api.getPreOrders();
      setPreOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      showToast(err?.message || 'Failed to load pre-orders', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPreOrders();
  }, []);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return (products || []).slice(0, 12);
    return (products || [])
      .filter((p) => (p?.name || '').toLowerCase().includes(q) || (p?.brand || '').toLowerCase().includes(q))
      .slice(0, 15);
  }, [products, productQuery]);

  const filteredPreOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return preOrders.filter((po) => {
      if (statusFilter !== 'All' && po.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (po.customerName || '').toLowerCase().includes(q) ||
        (po.customerPhone || '').toLowerCase().includes(q) ||
        (po.productName || '').toLowerCase().includes(q)
      );
    });
  }, [preOrders, searchTerm, statusFilter]);

  const handleSelectProduct = (p) => {
    const pid = p.id || p._id || '';
    const pname = p.name || '';
    const pimg = p.image || (p.images && p.images[0]) || '';
    setFormData((prev) => {
      const exists = prev.products.some(
        (item) => (pid && item.productId === pid) || item.productName === pname
      );
      if (exists) {
        return {
          ...prev,
          products: prev.products.filter(
            (item) => !((pid && item.productId === pid) || item.productName === pname)
          )
        };
      }
      return {
        ...prev,
        products: [...prev.products, { productId: pid, productName: pname, productImage: pimg, quantity: 1 }]
      };
    });
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!formData.customerName.trim() || !formData.customerPhone.trim() || formData.products.length === 0) {
      showToast('Please enter customer name, phone number, and select at least one product.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const created = await api.createPreOrder(formData);
      setPreOrders((prev) => [created, ...prev]);
      showToast('Pre-order saved!', 'success');
      setIsModalOpen(false);
      setFormData({
        customerName: '',
        customerPhone: '',
        products: [],
        notes: '',
        status: 'Pending'
      });
      setProductQuery('');
    } catch (err) {
      showToast(err?.message || 'Failed to save pre-order', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleStatusChange = async (id, newStatus) => {
    try {
      const updated = await api.updatePreOrder(id, { status: newStatus });
      setPreOrders((prev) => prev.map((po) => (po.id === id || po._id === id ? updated : po)));
      showToast(`Status updated to ${newStatus}`, 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to update status', 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this pre-order?')) return;
    try {
      await api.deletePreOrder(id);
      setPreOrders((prev) => prev.filter((po) => po.id !== id && po._id !== id));
      showToast('Pre-order deleted', 'info');
    } catch (err) {
      showToast(err?.message || 'Failed to delete pre-order', 'error');
    }
  };

  const formatWhatsAppUrl = (po) => {
    const digits = String(po.customerPhone || '').replace(/\D/g, '');
    const waPhone = digits.startsWith('0') ? `94${digits.slice(1)}` : digits;
    const text = encodeURIComponent(
      `Hi ${po.customerName}, your pre-order item "${po.productName}" is now available at HaveItAll.lk! Let us know if you'd like us to dispatch it.`
    );
    return `https://wa.me/${waPhone}?text=${text}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Clock className="w-6 h-6 text-cyan-600" />
            Pre-Orders
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Save customer pre-order requests with selected product, name, and phone number.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Pre-Order
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by customer name, phone, or product..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-cyan-500"
        >
          <option value="All">All Statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Pre-Orders List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading pre-orders...</div>
        ) : filteredPreOrders.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Clock className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">No pre-orders found</p>
            <p className="text-xs text-slate-500">Click "Add Pre-Order" to save a customer request.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Selected Product</th>
                  <th className="py-3 px-4">Qty</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredPreOrders.map((po) => {
                  const rowId = po.id || po._id;
                  return (
                    <tr key={rowId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          {po.customerName}
                        </div>
                        {po.notes && <p className="text-[11px] text-slate-500 mt-0.5">{po.notes}</p>}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        <a href={`tel:${po.customerPhone}`} className="inline-flex items-center gap-1 hover:text-cyan-700">
                          <Phone className="w-3 h-3 text-slate-400" />
                          {po.customerPhone}
                        </a>
                      </td>
                      <td className="py-3 px-4">
                        {Array.isArray(po.products) && po.products.length > 0 ? (
                          <div className="space-y-1.5">
                            {po.products.map((item, idx) => (
                              <div key={idx} className="flex items-center gap-2">
                                {item.productImage ? (
                                  <img src={item.productImage} alt={item.productName} className="w-7 h-7 rounded-md object-cover border border-slate-200 shrink-0" />
                                ) : (
                                  <div className="w-7 h-7 rounded-md bg-slate-100 flex items-center justify-center shrink-0">
                                    <Package className="w-3.5 h-3.5 text-slate-400" />
                                  </div>
                                )}
                                <span className="font-medium text-slate-800 line-clamp-1">{item.productName}</span>
                                <span className="text-[10px] font-bold text-slate-500 shrink-0">×{item.quantity || 1}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2.5">
                            {po.productImage ? (
                              <img src={po.productImage} alt={po.productName} className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0" />
                            ) : (
                              <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                                <Package className="w-4 h-4 text-slate-400" />
                              </div>
                            )}
                            <span className="font-medium text-slate-800 line-clamp-2">{po.productName}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700">{po.quantity || 1}</td>
                      <td className="py-3 px-4">
                        <select
                          value={po.status || 'Pending'}
                          onChange={(e) => handleStatusChange(rowId, e.target.value)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${STATUS_BADGE[po.status] || STATUS_BADGE.Pending}`}
                        >
                          {STATUS_OPTIONS.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={formatWhatsAppUrl(po)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors"
                            title="Notify via WhatsApp"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDelete(rowId)}
                            className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors cursor-pointer"
                            title="Delete Pre-Order"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Pre-Order Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Add Pre-Order Customer</h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Customer Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.customerName}
                    onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                    placeholder="e.g., Nimali Perera"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={formData.customerPhone}
                    onChange={(e) => setFormData({ ...formData, customerPhone: e.target.value })}
                    placeholder="e.g., 0771234567"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Select Products * ({formData.products.length} selected)
                </label>
                <input
                  type="text"
                  value={productQuery}
                  onChange={(e) => setProductQuery(e.target.value)}
                  placeholder="Search product by name or brand to add..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
                />

                {formData.products.length > 0 && (
                  <div className="mt-2 space-y-1.5 max-h-32 overflow-y-auto">
                    {formData.products.map((item, idx) => (
                      <div
                        key={item.productId || idx}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-cyan-50 border border-cyan-200"
                      >
                        <span className="truncate flex-1 font-semibold text-slate-800">{item.productName}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={(e) => {
                              const qty = Math.max(1, Number(e.target.value) || 1);
                              setFormData((prev) => ({
                                ...prev,
                                products: prev.products.map((p, i) => (i === idx ? { ...p, quantity: qty } : p))
                              }));
                            }}
                            className="w-14 px-1.5 py-0.5 text-center border border-cyan-300 rounded-md bg-white font-semibold"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({
                                ...prev,
                                products: prev.products.filter((_, i) => i !== idx)
                              }))
                            }
                            className="p-1 text-rose-600 hover:bg-rose-100 rounded-md cursor-pointer"
                            title="Remove"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {filteredProducts.length > 0 && (
                  <div className="mt-1.5 max-h-36 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/50">
                    {filteredProducts.map((p) => {
                      const pid = p.id || p._id || '';
                      const isSelected = formData.products.some(
                        (item) => (pid && item.productId === pid) || item.productName === p.name
                      );
                      return (
                        <button
                          key={pid || p.name}
                          type="button"
                          onClick={() => handleSelectProduct(p)}
                          className={`w-full px-3 py-2 text-left flex items-center gap-2.5 hover:bg-cyan-50 transition-colors cursor-pointer ${
                            isSelected ? 'bg-cyan-50/90 font-semibold' : ''
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            readOnly
                            className="rounded border-slate-300 text-cyan-600 pointer-events-none"
                          />
                          {p.image && (
                            <img src={p.image} alt={p.name} className="w-7 h-7 rounded-md object-cover shrink-0 border border-slate-200" />
                          )}
                          <span className="truncate flex-1 text-slate-800">{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-cyan-500"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes (Optional)</label>
                <textarea
                  rows="2"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Shade, size, or customer note..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 resize-y"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? 'Saving...' : 'Save Pre-Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
