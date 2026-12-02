import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import { normalizeCouponCode, getTodayDateIso } from '../../utils/couponHelpers';
import {
  Ticket,
  Plus,
  Search,
  Edit2,
  Trash2,
  X,
  Package,
  Award,
  Layers,
  Globe,
  Copy,
  Check,
  Sparkles,
  RefreshCw,
  Calendar,
  ToggleLeft,
  ToggleRight
} from 'lucide-react';

const SCOPE_OPTIONS = [
  {
    key: 'product',
    label: 'Product-wise',
    desc: 'Specific product(s)',
    icon: Package
  },
  {
    key: 'brand',
    label: 'Brand-wise',
    desc: 'All items of brand(s)',
    icon: Award
  },
  {
    key: 'category',
    label: 'Category-wise',
    desc: 'Entire category(ies)',
    icon: Layers
  },
  {
    key: 'all',
    label: 'Storewide',
    desc: 'Every catalog item',
    icon: Globe
  }
];

const INITIAL_FORM = {
  code: '',
  description: '',
  discountType: 'percentage',
  discountValue: '10',
  scope: 'product',
  targetProductIds: [],
  targetBrands: [],
  targetCategories: [],
  minOrderAmount: '',
  maxDiscountAmount: '',
  expiresAt: '',
  usageLimit: '',
  isActive: true
};

export const AdminCoupons = () => {
  const {
    coupons = [],
    products = [],
    brands = [],
    categories = [],
    refreshCoupons,
    addCoupon,
    updateCoupon,
    deleteCoupon,
    formatPrice,
    showToast
  } = useStore();

  const [searchParams, setSearchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState('');
  const [scopeFilter, setScopeFilter] = useState('all_tabs');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [targetSearch, setTargetSearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    if (typeof refreshCoupons === 'function') {
      refreshCoupons();
    }
  }, [refreshCoupons]);

  // Support opening pre-filled product coupon modal from AdminProducts (?productId=...)
  useEffect(() => {
    const prodId = searchParams.get('productId');
    if (prodId && products.length > 0) {
      const targetProd = products.find((p) => String(p.id) === String(prodId) || String(p._id) === String(prodId));
      if (targetProd) {
        const prefix = String(targetProd.name || 'ITEM')
          .replace(/[^a-zA-Z0-9]/g, '')
          .slice(0, 6)
          .toUpperCase();
        setEditingCoupon(null);
        setFormData({
          ...INITIAL_FORM,
          code: `${prefix || 'SAVE'}10`,
          description: `Special offer on ${targetProd.name}`,
          scope: 'product',
          targetProductIds: [String(targetProd.id)]
        });
        setTargetSearch('');
        setIsModalOpen(true);
      }
      searchParams.delete('productId');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, products, setSearchParams]);

  // Distinct brand list from Brands collection + Products
  const allBrandOptions = useMemo(() => {
    const map = new Map();
    for (const b of brands) {
      if (b?.name) map.set(b.name.trim().toLowerCase(), { name: b.name.trim(), logo: b.logo || '' });
    }
    for (const p of products) {
      const name = String(p?.brand || '').trim();
      if (name && !map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), { name, logo: '' });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [brands, products]);

  // Distinct category & subcategory list
  const allCategoryOptions = useMemo(() => {
    const set = new Set();
    for (const c of categories) {
      if (c?.name) set.add(c.name.trim());
    }
    for (const p of products) {
      if (p?.category) set.add(String(p.category).trim());
      if (Array.isArray(p?.subCategories)) {
        p.subCategories.forEach((sc) => sc && set.add(String(sc).trim()));
      }
    }
    return Array.from(set).filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [categories, products]);

  const productNameById = useMemo(() => {
    const m = new Map();
    for (const p of products) {
      if (p?.id) m.set(String(p.id), p.name);
      if (p?._id) m.set(String(p._id), p.name);
    }
    return m;
  }, [products]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshCoupons();
      showToast('Coupons synced with database!', 'success');
    } finally {
      setIsRefreshing(false);
    }
  };

  const openCreateModal = (defaultScope = 'product') => {
    setEditingCoupon(null);
    setFormData({
      ...INITIAL_FORM,
      scope: defaultScope
    });
    setTargetSearch('');
    setIsModalOpen(true);
  };

  const openEditModal = (coupon) => {
    setEditingCoupon(coupon);
    setFormData({
      code: coupon.code || '',
      description: coupon.description || '',
      discountType: coupon.discountType === 'fixed' ? 'fixed' : 'percentage',
      discountValue: String(coupon.discountValue ?? ''),
      scope: coupon.scope || 'all',
      targetProductIds: Array.isArray(coupon.targetProductIds) ? coupon.targetProductIds : [],
      targetBrands: Array.isArray(coupon.targetBrands) ? coupon.targetBrands : [],
      targetCategories: Array.isArray(coupon.targetCategories) ? coupon.targetCategories : [],
      minOrderAmount: coupon.minOrderAmount ? String(coupon.minOrderAmount) : '',
      maxDiscountAmount: coupon.maxDiscountAmount ? String(coupon.maxDiscountAmount) : '',
      expiresAt: coupon.expiresAt || '',
      usageLimit: coupon.usageLimit ? String(coupon.usageLimit) : '',
      isActive: coupon.isActive !== false
    });
    setTargetSearch('');
    setIsModalOpen(true);
  };

  const handleGenerateRandomCode = () => {
    const val = Math.max(5, Number(formData.discountValue) || 10);
    let prefix = 'HAVE';
    if (formData.scope === 'brand' && formData.targetBrands[0]) {
      prefix = formData.targetBrands[0].replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
    } else if (formData.scope === 'category' && formData.targetCategories[0]) {
      prefix = formData.targetCategories[0].replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
    } else if (formData.scope === 'product' && formData.targetProductIds[0]) {
      const pname = productNameById.get(String(formData.targetProductIds[0])) || 'PROD';
      prefix = pname.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
    }
    const suffix = Math.random().toString(36).substring(2, 5).toUpperCase();
    setFormData((prev) => ({ ...prev, code: `${prefix || 'PROMO'}${val}${suffix}` }));
  };

  const toggleSelection = (field, itemValue) => {
    setFormData((prev) => {
      const current = Array.isArray(prev[field]) ? prev[field] : [];
      const exists = current.includes(itemValue);
      return {
        ...prev,
        [field]: exists ? current.filter((v) => v !== itemValue) : [...current, itemValue]
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const code = normalizeCouponCode(formData.code);
    if (!code) {
      showToast('Please enter a coupon code.', 'error');
      return;
    }

    const discountValue = Number(formData.discountValue);
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      showToast('Discount value must be greater than 0.', 'error');
      return;
    }
    if (formData.discountType === 'percentage' && discountValue > 100) {
      showToast('Percentage discount cannot exceed 100%.', 'error');
      return;
    }

    if (formData.scope === 'product' && formData.targetProductIds.length === 0) {
      showToast('Please select at least one product for a product-wise coupon.', 'error');
      return;
    }
    if (formData.scope === 'brand' && formData.targetBrands.length === 0) {
      showToast('Please select at least one brand for a brand-wise coupon.', 'error');
      return;
    }
    if (formData.scope === 'category' && formData.targetCategories.length === 0) {
      showToast('Please select at least one category for a category-wise coupon.', 'error');
      return;
    }

    const payload = {
      code,
      description: formData.description.trim(),
      discountType: formData.discountType,
      discountValue,
      scope: formData.scope,
      targetProductIds: formData.scope === 'product' ? formData.targetProductIds : [],
      targetBrands: formData.scope === 'brand' ? formData.targetBrands : [],
      targetCategories: formData.scope === 'category' ? formData.targetCategories : [],
      minOrderAmount: Math.max(0, Number(formData.minOrderAmount) || 0),
      maxDiscountAmount: Math.max(0, Number(formData.maxDiscountAmount) || 0),
      expiresAt: formData.expiresAt.trim(),
      usageLimit: Math.max(0, Number(formData.usageLimit) || 0),
      isActive: formData.isActive
    };

    setIsSaving(true);
    try {
      const res = editingCoupon
        ? await updateCoupon(editingCoupon.id || editingCoupon._id, payload)
        : await addCoupon(payload);
      if (res.success) {
        setIsModalOpen(false);
        setEditingCoupon(null);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyCode = (code, id) => {
    navigator.clipboard?.writeText(code);
    setCopiedId(id);
    showToast(`Copied coupon "${code}"!`, 'info');
    setTimeout(() => setCopiedId(null), 1800);
  };

  const today = getTodayDateIso();

  const filteredCoupons = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return coupons.filter((c) => {
      if (scopeFilter !== 'all_tabs' && (c.scope || 'all') !== scopeFilter) return false;
      if (!q) return true;
      const targetNames = [
        ...(c.targetBrands || []),
        ...(c.targetCategories || []),
        ...(c.targetProductIds || []).map((id) => productNameById.get(String(id)) || id)
      ].join(' ');
      return `${c.code || ''} ${c.description || ''} ${targetNames}`.toLowerCase().includes(q);
    });
  }, [coupons, searchTerm, scopeFilter, productNameById]);

  const filteredTargetProducts = useMemo(() => {
    const q = targetSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      `${p.name || ''} ${p.brand || ''} ${p.category || ''}`.toLowerCase().includes(q)
    );
  }, [products, targetSearch]);

  const filteredTargetBrands = useMemo(() => {
    const q = targetSearch.trim().toLowerCase();
    if (!q) return allBrandOptions;
    return allBrandOptions.filter((b) => b.name.toLowerCase().includes(q));
  }, [allBrandOptions, targetSearch]);

  const filteredTargetCategories = useMemo(() => {
    const q = targetSearch.trim().toLowerCase();
    if (!q) return allCategoryOptions;
    return allCategoryOptions.filter((c) => c.toLowerCase().includes(q));
  }, [allCategoryOptions, targetSearch]);

  const renderTargetsSummary = (c) => {
    const scope = c.scope || 'all';
    if (scope === 'all') {
      return <span className="text-slate-600 font-medium">All Catalog Products</span>;
    }
    if (scope === 'brand') {
      const list = c.targetBrands || [];
      return (
        <div className="flex flex-wrap gap-1">
          {list.map((b) => (
            <span key={b} className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-800 border border-purple-200 text-[10px] font-bold">
              {b}
            </span>
          ))}
        </div>
      );
    }
    if (scope === 'category') {
      const list = c.targetCategories || [];
      return (
        <div className="flex flex-wrap gap-1">
          {list.map((cat) => (
            <span key={cat} className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
              {cat}
            </span>
          ))}
        </div>
      );
    }
    const prodIds = c.targetProductIds || [];
    const shown = prodIds.slice(0, 3);
    const extra = prodIds.length - shown.length;
    return (
      <div className="flex flex-wrap gap-1">
        {shown.map((id) => (
          <span key={id} className="px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-200 text-[10px] font-bold max-w-[180px] truncate">
            {productNameById.get(String(id)) || id}
          </span>
        ))}
        {extra > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
            +{extra} more
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-slate-900 flex items-center gap-2.5">
            <Ticket className="w-7 h-7 text-cyan-600" />
            <span>Coupons & Promo Codes</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Create targeted promo coupons for specific products, brands, categories, or storewide offers.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-cyan-300 text-slate-700 font-bold text-xs shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-cyan-600 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>

          <button
            type="button"
            onClick={() => openCreateModal('product')}
            className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs shadow-md transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Coupon</span>
          </button>
        </div>
      </div>

      {/* Quick Scope Creation Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {SCOPE_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const count = coupons.filter((c) => (c.scope || 'all') === opt.key).length;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => openCreateModal(opt.key)}
              className="p-4 rounded-2xl bg-white border border-slate-200/90 hover:border-cyan-400 hover:shadow-xs text-left transition-all flex items-center justify-between gap-3 cursor-pointer group"
            >
              <div>
                <p className="text-xs font-bold text-slate-900 group-hover:text-cyan-700 flex items-center gap-1.5">
                  <Icon className="w-4 h-4 text-cyan-600" />
                  <span>{opt.label}</span>
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</p>
              </div>
              <div className="text-right">
                <span className="text-lg font-extrabold text-slate-900 block leading-none">{count}</span>
                <span className="text-[10px] font-semibold text-cyan-700">+ New</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filters & Coupons List */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { key: 'all_tabs', label: 'All Coupons' },
              { key: 'product', label: 'Product-wise' },
              { key: 'brand', label: 'Brand-wise' },
              { key: 'category', label: 'Category-wise' },
              { key: 'all', label: 'Storewide' }
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setScopeFilter(tab.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  scopeFilter === tab.key
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search code, product, brand, category..."
              className="pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-cyan-500 w-full sm:w-64"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-100">
                <th className="py-3.5 px-4">Code</th>
                <th className="py-3.5 px-4">Discount</th>
                <th className="py-3.5 px-4">Scope &amp; Targets</th>
                <th className="py-3.5 px-4">Usage &amp; Limits</th>
                <th className="py-3.5 px-4">Expiry</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredCoupons.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    No coupons created yet. Click <strong>Create Coupon</strong> above to add product, brand, or category promo codes.
                  </td>
                </tr>
              ) : (
                filteredCoupons.map((c) => {
                  const id = c.id || c._id;
                  const isExpired = c.expiresAt && c.expiresAt < today;
                  return (
                    <tr key={id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-extrabold text-slate-900 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg">
                            {c.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyCode(c.code, id)}
                            className="p-1 text-slate-400 hover:text-cyan-700 cursor-pointer"
                            title="Copy code"
                          >
                            {copiedId === id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                        {c.description && (
                          <p className="text-[11px] text-slate-500 mt-1 max-w-[200px] truncate">{c.description}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-extrabold text-emerald-700 whitespace-nowrap">
                        {c.discountType === 'fixed'
                          ? `${formatPrice(c.discountValue)} OFF`
                          : `${c.discountValue}% OFF`}
                        {c.minOrderAmount > 0 && (
                          <span className="block text-[10px] font-normal text-slate-500">
                            Min: {formatPrice(c.minOrderAmount)}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 max-w-[280px]">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                          {c.scope === 'all' ? 'Storewide' : `${c.scope}-wise`}
                        </span>
                        {renderTargetsSummary(c)}
                      </td>
                      <td className="py-3.5 px-4 text-[11px]">
                        <span className="font-bold text-slate-900">{Number(c.usedCount || 0)}</span>
                        <span className="text-slate-400">
                          {' '}
                          / {Number(c.usageLimit) > 0 ? c.usageLimit : 'Unlimited'} uses
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px]">
                        {c.expiresAt ? (
                          <span className={isExpired ? 'text-rose-600 font-bold' : 'text-slate-600'}>
                            {c.expiresAt} {isExpired ? '(Expired)' : ''}
                          </span>
                        ) : (
                          <span className="text-slate-400">No expiry</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => updateCoupon(id, { isActive: c.isActive === false })}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer border ${
                            c.isActive !== false && !isExpired
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {c.isActive !== false ? (
                            <ToggleRight className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <ToggleLeft className="w-4 h-4 text-slate-400" />
                          )}
                          <span>{c.isActive !== false ? 'Active' : 'Paused'}</span>
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-700 hover:bg-cyan-50 cursor-pointer"
                            title="Edit Coupon"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete coupon "${c.code}"?`)) {
                                deleteCoupon(id);
                              }
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Delete Coupon"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Coupon Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/60 backdrop-blur-sm"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-heading text-lg font-bold text-slate-900">
                  {editingCoupon ? `Edit Coupon: ${editingCoupon.code}` : 'Create Promo Coupon'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Choose product-wise, brand-wise, category-wise, or storewide discount targets.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-5 text-xs">
              {/* Code + Auto Generate */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Coupon Code *
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      required
                      value={formData.code}
                      onChange={(e) => setFormData({ ...formData, code: normalizeCouponCode(e.target.value) })}
                      placeholder="e.g. SERUM15 or MARS20"
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold uppercase focus:outline-none focus:border-cyan-500"
                    />
                    <button
                      type="button"
                      onClick={handleGenerateRandomCode}
                      className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                      title="Generate code automatically"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-cyan-600" />
                      <span>Auto</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Description / Note
                  </label>
                  <input
                    type="text"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="e.g. Weekend flash offer"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* Discount Value & Limits */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Discount Type</label>
                  <select
                    value={formData.discountType}
                    onChange={(e) => setFormData({ ...formData, discountType: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed Amount (LKR)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Discount Value ({formData.discountType === 'fixed' ? 'LKR' : '%'}) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={formData.discountType === 'percentage' ? 100 : undefined}
                    required
                    value={formData.discountValue}
                    onChange={(e) => setFormData({ ...formData, discountValue: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-cyan-500 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Min Eligible Spend (LKR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formData.minOrderAmount}
                    onChange={(e) => setFormData({ ...formData, minOrderAmount: e.target.value })}
                    placeholder="0 (optional)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* Target Scope Selector */}
              <div>
                <label className="block font-bold text-slate-700 mb-2">
                  Apply Coupon To *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {SCOPE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = formData.scope === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          setFormData((prev) => ({ ...prev, scope: opt.key }));
                          setTargetSearch('');
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'border-cyan-600 bg-cyan-50/70 text-cyan-900 shadow-2xs'
                            : 'border-slate-200 hover:border-slate-300 text-slate-700'
                        }`}
                      >
                        <Icon className={`w-4 h-4 mb-1 ${active ? 'text-cyan-600' : 'text-slate-400'}`} />
                        <span className="font-bold block leading-tight">{opt.label}</span>
                        <span className="text-[10px] text-slate-500">{opt.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Target Multi-Select Checklist */}
              {formData.scope !== 'all' && (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="font-bold text-slate-800">
                      {formData.scope === 'product' && `Select Product(s) (${formData.targetProductIds.length} selected)`}
                      {formData.scope === 'brand' && `Select Brand(s) (${formData.targetBrands.length} selected)`}
                      {formData.scope === 'category' && `Select Category(ies) (${formData.targetCategories.length} selected)`}
                    </span>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={targetSearch}
                        onChange={(e) => setTargetSearch(e.target.value)}
                        placeholder={`Filter ${formData.scope}s...`}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] focus:outline-none focus:border-cyan-500 w-44"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (formData.scope === 'product') {
                            setFormData((p) => ({ ...p, targetProductIds: products.map((x) => String(x.id)) }));
                          } else if (formData.scope === 'brand') {
                            setFormData((p) => ({ ...p, targetBrands: allBrandOptions.map((x) => x.name) }));
                          } else if (formData.scope === 'category') {
                            setFormData((p) => ({ ...p, targetCategories: [...allCategoryOptions] }));
                          }
                        }}
                        className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[10px] font-bold text-cyan-700 hover:bg-cyan-50 cursor-pointer"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (formData.scope === 'product') setFormData((p) => ({ ...p, targetProductIds: [] }));
                          else if (formData.scope === 'brand') setFormData((p) => ({ ...p, targetBrands: [] }));
                          else if (formData.scope === 'category') setFormData((p) => ({ ...p, targetCategories: [] }));
                        }}
                        className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[10px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 rounded-xl bg-white border border-slate-200">
                    {formData.scope === 'product' && filteredTargetProducts.map((p) => {
                      const checked = formData.targetProductIds.includes(String(p.id));
                      return (
                        <label
                          key={p.id}
                          className={`flex items-center gap-3 p-2.5 cursor-pointer hover:bg-slate-50 ${checked ? 'bg-cyan-50/50' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelection('targetProductIds', String(p.id))}
                            className="accent-cyan-600 shrink-0"
                          />
                          <img src={p.image} alt="" className="w-8 h-8 rounded object-cover border border-slate-100 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-slate-900 truncate">{p.name}</p>
                            <p className="text-[10px] text-slate-500">{p.brand || 'HAVEITALL'} • {p.category}</p>
                          </div>
                          <span className="font-bold text-slate-700 shrink-0">{formatPrice(p.price)}</span>
                        </label>
                      );
                    })}

                    {formData.scope === 'brand' && filteredTargetBrands.map((b) => {
                      const checked = formData.targetBrands.includes(b.name);
                      const count = products.filter((p) => String(p.brand || '').trim().toLowerCase() === b.name.toLowerCase()).length;
                      return (
                        <label
                          key={b.name}
                          className={`flex items-center gap-3 p-2.5 cursor-pointer hover:bg-slate-50 ${checked ? 'bg-cyan-50/50' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelection('targetBrands', b.name)}
                            className="accent-cyan-600 shrink-0"
                          />
                          <span className="font-bold text-slate-900 flex-1">{b.name}</span>
                          <span className="text-[10px] text-slate-500">{count} product{count !== 1 ? 's' : ''}</span>
                        </label>
                      );
                    })}

                    {formData.scope === 'category' && filteredTargetCategories.map((cat) => {
                      const checked = formData.targetCategories.includes(cat);
                      return (
                        <label
                          key={cat}
                          className={`flex items-center gap-3 p-2.5 cursor-pointer hover:bg-slate-50 ${checked ? 'bg-cyan-50/50' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelection('targetCategories', cat)}
                            className="accent-cyan-600 shrink-0"
                          />
                          <span className="font-bold text-slate-900 flex-1">{cat}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Optional Expiry, Cap, Usage Limit & Active Toggle */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {formData.discountType === 'percentage' && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Max Discount Cap (LKR)</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.maxDiscountAmount}
                      onChange={(e) => setFormData({ ...formData, maxDiscountAmount: e.target.value })}
                      placeholder="No limit"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Usage Limit</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.usageLimit}
                    onChange={(e) => setFormData({ ...formData, usageLimit: e.target.value })}
                    placeholder="Unlimited"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>Expiry Date (Optional)</span>
                  </label>
                  <input
                    type="date"
                    value={formData.expiresAt}
                    onChange={(e) => setFormData({ ...formData, expiresAt: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.isActive}
                  onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  className="accent-cyan-600"
                />
                <span className="font-bold text-slate-800">Coupon Active (Customers can redeem this code immediately)</span>
              </label>

              {/* Modal Footer inside form */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold shadow-md cursor-pointer disabled:opacity-60"
                >
                  {isSaving ? 'Saving Coupon...' : editingCoupon ? 'Save Coupon Changes' : 'Create Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
