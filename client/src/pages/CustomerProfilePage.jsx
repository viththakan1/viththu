import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { SRI_LANKA_DISTRICTS } from '../utils/sriLankaDistricts';
import { FARDAR_CITIES_BY_DISTRICT } from '../utils/fardarCities';
import {
  sanitizeNameInput,
  sanitizePhoneInput,
  validateName,
  validatePhone
} from '../utils/formValidation';
import {
  isOrderDelivered,
  getOrderCreatedDate,
  getOrderDeliveredDate,
  formatShortDate,
  formatDateTime,
  getEstimatedDeliveryRange,
  getTransitDurationLabel,
  computeOrderTotal,
  parseOrderItemDisplay,
  resolveOrderItemForCart,
  buildOrderDeliveryLog
} from '../utils/customerOrderHelpers';
import { downloadOrderInvoice } from '../utils/invoiceGenerator';
import { formatWhatsAppPhone } from '../utils/whatsappHelpers';
import {
  User,
  Package,
  MapPin,
  Phone,
  Calendar,
  Mail,
  Lock,
  LogOut,
  Save,
  CheckCircle2,
  Clock,
  Truck,
  Copy,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ShoppingBag,
  Sparkles,
  AlertCircle,
  HelpCircle,
  Check,
  RotateCcw,
  Star,
  Download,
  MessageCircle,
  X,
  FileText
} from 'lucide-react';

export const CustomerProfilePage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    currentCustomer,
    customerLogout,
    updateCustomerProfile,
    orders = [],
    products = [],
    refreshMyOrders,
    addToCart,
    setIsCartOpen,
    addReview,
    settings = {},
    formatPrice,
    showToast
  } = useStore();

  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(tabParam === 'orders' ? 'orders' : 'profile');
  const [isSaving, setIsSaving] = useState(false);
  const [copiedWaybill, setCopiedWaybill] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [expandedDeliveredIds, setExpandedDeliveredIds] = useState([]);
  const [deliveryLogOrder, setDeliveryLogOrder] = useState(null);
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Form State initialized from currentCustomer
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone1: '',
    phone2: '',
    address: '',
    district: 'Colombo',
    city: 'Colombo',
    dob: '',
    newPassword: ''
  });

  useEffect(() => {
    if (!currentCustomer) {
      navigate('/login', { replace: true });
      return;
    }
    if (typeof refreshMyOrders === 'function') {
      refreshMyOrders();
    }
    setFormData({
      name: sanitizeNameInput(currentCustomer.name || ''),
      email: currentCustomer.email || '',
      phone1: sanitizePhoneInput(currentCustomer.phone1 || ''),
      phone2: sanitizePhoneInput(currentCustomer.phone2 || ''),
      address: currentCustomer.address || '',
      district: currentCustomer.district || 'Colombo',
      city: currentCustomer.city || currentCustomer.district || 'Colombo',
      dob: currentCustomer.dob || '',
      newPassword: ''
    });
  }, [currentCustomer, navigate]);

  useEffect(() => {
    if (tabParam === 'orders') {
      setActiveTab('orders');
    } else if (tabParam === 'profile') {
      setActiveTab('profile');
    }
  }, [tabParam]);

  const switchTab = (tab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  if (!currentCustomer) return null;

  // Filter orders for this customer (by customerId, userId, email, or primary telephone number)
  const customerOrders = (orders || []).filter((order) => {
    if (!order) return false;
    const byId =
      (order.customerId && currentCustomer?.id && String(order.customerId) === String(currentCustomer.id)) ||
      (order.userId && currentCustomer?.id && String(order.userId) === String(currentCustomer.id));
    const byEmail =
      typeof order.email === 'string' &&
      typeof currentCustomer?.email === 'string' &&
      order.email.trim().toLowerCase() === currentCustomer.email.trim().toLowerCase();
    const byCustomerEmail =
      typeof order.customerEmail === 'string' &&
      typeof currentCustomer?.email === 'string' &&
      order.customerEmail.trim().toLowerCase() === currentCustomer.email.trim().toLowerCase();
    const custDigits = String(currentCustomer?.telephone1 || currentCustomer?.phone1 || '').replace(/\D/g, '').slice(-9);
    const ordDigits = String(order.telephone1 || order.phone || '').replace(/\D/g, '').slice(-9);
    const byPhone = custDigits.length >= 9 && ordDigits.length >= 9 && custDigits === ordDigits;
    return Boolean(byId || byEmail || byCustomerEmail || byPhone);
  });

  const needsProfileCompletion = !currentCustomer?.address || !(currentCustomer?.telephone1 || currentCustomer?.phone1);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const nameErr = validateName(formData.name, 'Full Name');
    const phone1Err = validatePhone(formData.phone1, { required: true, label: 'Telephone No 1' });
    const phone2Err = validatePhone(formData.phone2, { required: false, label: 'Telephone No 2' });

    if (nameErr || phone1Err || phone2Err) {
      setFieldErrors({ name: nameErr, phone1: phone1Err, phone2: phone2Err });
      showToast(nameErr || phone1Err || phone2Err, 'error');
      return;
    }

    setIsSaving(true);
    const updates = {
      name: formData.name.trim(),
      phone1: formData.phone1.trim(),
      phone2: formData.phone2.trim(),
      address: formData.address.trim(),
      district: formData.district,
      city: formData.city || formData.district,
      dob: formData.dob
    };

    if (formData.newPassword) {
      if (formData.newPassword.length < 6) {
        showToast('New password must be at least 6 characters long', 'error');
        setIsSaving(false);
        return;
      }
      updates.password = formData.newPassword;
    }

    const res = await updateCustomerProfile(updates);
    setIsSaving(false);
    if (res.success && formData.newPassword) {
      setFormData(prev => ({ ...prev, newPassword: '' }));
    }
  };

  const handleCopyWaybill = (trackingNo) => {
    if (!trackingNo) return;
    navigator.clipboard?.writeText(trackingNo);
    setCopiedWaybill(trackingNo);
    showToast(`Tracking number ${trackingNo} copied!`, 'info');
    setTimeout(() => setCopiedWaybill(null), 2500);
  };

  // Tracking Stages Logic
  const getStageIndex = (status) => {
    const s = (status || '').toLowerCase();
    if (s.includes('cancel')) return -1;
    if (s.includes('deliver')) return 4;
    if (s.includes('partial')) return 2;
    if (s.includes('transit') || s.includes('courier') || s.includes('shipped') || s.includes('dispatch')) return 3;
    if (s.includes('process') || s.includes('pack')) return 1;
    return 0; // Default Pending / Placed
  };

  const activeOrders = customerOrders.filter((order) => !isOrderDelivered(order));
  const deliveredOrders = customerOrders.filter((order) => isOrderDelivered(order));

  const toggleDeliveredExpand = (orderId) => {
    setExpandedDeliveredIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
  };

  const allDeliveredExpanded =
    deliveredOrders.length > 0 &&
    deliveredOrders.every((o) => expandedDeliveredIds.includes(o.id));

  const handleToggleExpandAllDelivered = () => {
    if (allDeliveredExpanded) {
      setExpandedDeliveredIds([]);
    } else {
      setExpandedDeliveredIds(deliveredOrders.map((o) => o.id));
    }
  };

  const handleReorderAll = (order) => {
    const items = Array.isArray(order?.products) ? order.products : [];
    if (items.length === 0) return;
    items.forEach((item) => {
      const resolved = resolveOrderItemForCart(item, products);
      if (typeof addToCart === 'function') {
        addToCart(resolved.product, resolved.size, resolved.color, resolved.quantity);
      }
    });
    showToast(`Added ${items.length} item${items.length > 1 ? 's' : ''} from #${order.id} to your bag!`, 'success');
    if (typeof setIsCartOpen === 'function') {
      setIsCartOpen(true);
    }
  };

  const handleBuyAgainItem = (item) => {
    const resolved = resolveOrderItemForCart(item, products);
    if (typeof addToCart === 'function') {
      addToCart(resolved.product, resolved.size, resolved.color, resolved.quantity);
    }
    showToast(`Added "${resolved.product.name}" to your bag!`, 'success');
    if (typeof setIsCartOpen === 'function') {
      setIsCartOpen(true);
    }
  };

  const handleOpenReviewModal = (item, order) => {
    const resolved = resolveOrderItemForCart(item, products);
    setReviewTarget({
      productId: resolved.product.id || resolved.product._id || item.id || 'general',
      productName: resolved.product.name,
      image: resolved.product.image || item.image || '',
      orderId: order.id
    });
    setReviewRating(5);
    setReviewComment('');
  };

  const handleSubmitOrderReview = async (e) => {
    e.preventDefault();
    if (!reviewTarget || !reviewComment.trim()) {
      showToast('Please write a short review before submitting.', 'error');
      return;
    }
    setIsSubmittingReview(true);
    try {
      await addReview({
        productId: reviewTarget.productId,
        author: currentCustomer?.name || 'Verified Shopper',
        city: currentCustomer?.city || currentCustomer?.district || 'Colombo',
        rating: reviewRating,
        comment: reviewComment.trim()
      });
      setReviewTarget(null);
      setReviewComment('');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const trackingSteps = [
    { label: 'Order Placed', desc: 'Received & verified' },
    { label: 'Processing', desc: 'Packed at warehouse' },
    { label: 'Handed to Courier', desc: 'Waybill scanned' },
    { label: 'In Transit', desc: 'Out for delivery' },
    { label: 'Delivered', desc: 'Handed to customer' }
  ];

  const supportWhatsAppPhone = formatWhatsAppPhone(settings?.whatsapp || settings?.phone || '94770650063');

  return (
    <div className="min-h-screen py-8 sm:py-12 bg-[#F8FAFC]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Profile Header Banner */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-xs border border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 rounded-full bg-cyan-100/40 blur-3xl pointer-events-none" />

          <div className="flex items-center gap-4 sm:gap-6 relative z-10">
            {currentCustomer.avatar ? (
              <img
                src={currentCustomer.avatar}
                alt={currentCustomer.name || 'Customer'}
                referrerPolicy="no-referrer"
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover shadow-lg border-2 border-[#E8E0D4] shrink-0"
              />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-cyan-500 to-teal-600 text-white font-extrabold text-2xl sm:text-3xl flex items-center justify-center shadow-lg shadow-cyan-500/20 shrink-0">
                {currentCustomer.name ? currentCustomer.name.charAt(0).toUpperCase() : 'U'}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-heading text-xl sm:text-2xl font-bold text-slate-900">
                  {currentCustomer.name}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-100 text-cyan-800 border border-cyan-200">
                  Verified Shopper
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                <span>{currentCustomer.email}</span>
                {currentCustomer.phone1 && (
                  <>
                    <span className="text-slate-300">•</span>
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{currentCustomer.phone1}</span>
                  </>
                )}
                {currentCustomer.district && (
                  <>
                    <span className="text-slate-300">•</span>
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{currentCustomer.district}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 relative z-10 shrink-0">
            <Link
              to="/shop"
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <ShoppingBag className="w-4 h-4 text-cyan-400" />
              <span>Browse Shop</span>
            </Link>
            <button
              type="button"
              onClick={customerLogout}
              className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-rose-50 hover:border-rose-200 text-slate-700 hover:text-rose-600 font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200/80 gap-2 sm:gap-4 overflow-x-auto pb-px">
          <button
            type="button"
            onClick={() => switchTab('profile')}
            className={`pb-3 px-3 sm:px-4 font-bold text-xs sm:text-sm flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'profile'
                ? 'border-cyan-600 text-cyan-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Profile Details & Addresses</span>
          </button>

          <button
            type="button"
            onClick={() => switchTab('orders')}
            className={`pb-3 px-3 sm:px-4 font-bold text-xs sm:text-sm flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'orders'
                ? 'border-cyan-600 text-cyan-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>My Orders & Live Tracking</span>
            {customerOrders.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-100 text-cyan-800">
                {customerOrders.length}
              </span>
            )}
          </button>
        </div>

        {/* TAB 1: PROFILE DETAILS */}
        {activeTab === 'profile' && (
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-xs border border-slate-100 space-y-6">
            {needsProfileCompletion && (
              <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E8E0D4] text-xs text-[#1E1C1A] flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-[#B8925A] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Complete your delivery details</p>
                  <p className="text-slate-600 mt-0.5">
                    Add your delivery address, district, and primary telephone number below so future checkouts auto-fill in one click.
                  </p>
                </div>
              </div>
            )}
            <div>
              <h2 className="font-heading text-lg font-bold text-slate-900">
                Personal & Delivery Information
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Keep your contact details up to date so your orders and delivery parcels arrive smoothly.
              </p>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-5">
              {/* Full Name & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => {
                        setFormData({ ...formData, name: sanitizeNameInput(e.target.value) });
                        if (fieldErrors.name) setFieldErrors(prev => ({ ...prev, name: '' }));
                      }}
                      onBlur={() => setFieldErrors(prev => ({ ...prev, name: validateName(formData.name, 'Full Name') }))}
                      placeholder="e.g. Kasun Perera"
                      className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 transition-all bg-slate-50/50 focus:bg-white ${
                        fieldErrors.name
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                          : 'border-slate-200 focus:border-cyan-500 focus:ring-cyan-500/20'
                      }`}
                    />
                  </div>
                  {fieldErrors.name && (
                    <p className="text-[11px] text-rose-600 mt-1 font-medium">{fieldErrors.name}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      disabled
                      value={formData.email}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-500 bg-slate-100 cursor-not-allowed"
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Account email cannot be modified directly.
                  </span>
                </div>
              </div>

              {/* Telephone No 1 & Telephone No 2 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Telephone No 1 (Primary Contact) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={15}
                      required
                      value={formData.phone1}
                      onChange={(e) => {
                        setFormData({ ...formData, phone1: sanitizePhoneInput(e.target.value) });
                        if (fieldErrors.phone1) setFieldErrors(prev => ({ ...prev, phone1: '' }));
                      }}
                      onBlur={() => setFieldErrors(prev => ({ ...prev, phone1: validatePhone(formData.phone1, { required: true, label: 'Telephone No 1' }) }))}
                      placeholder="0771234567"
                      className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 transition-all bg-slate-50/50 focus:bg-white ${
                        fieldErrors.phone1
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                          : 'border-slate-200 focus:border-cyan-500 focus:ring-cyan-500/20'
                      }`}
                    />
                  </div>
                  {fieldErrors.phone1 && (
                    <p className="text-[11px] text-rose-600 mt-1 font-medium">{fieldErrors.phone1}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Telephone No 2 (Secondary / WhatsApp)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={15}
                      value={formData.phone2}
                      onChange={(e) => {
                        setFormData({ ...formData, phone2: sanitizePhoneInput(e.target.value) });
                        if (fieldErrors.phone2) setFieldErrors(prev => ({ ...prev, phone2: '' }));
                      }}
                      onBlur={() => setFieldErrors(prev => ({ ...prev, phone2: validatePhone(formData.phone2, { required: false, label: 'Telephone No 2' }) }))}
                      placeholder="0719876543 (optional)"
                      className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 transition-all bg-slate-50/50 focus:bg-white ${
                        fieldErrors.phone2
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                          : 'border-slate-200 focus:border-cyan-500 focus:ring-cyan-500/20'
                      }`}
                    />
                  </div>
                  {fieldErrors.phone2 && (
                    <p className="text-[11px] text-rose-600 mt-1 font-medium">{fieldErrors.phone2}</p>
                  )}
                </div>
              </div>

              {/* Delivery Address */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Default Delivery Street Address
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                  <textarea
                    rows={2}
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="e.g. No. 45/2, Temple Road, Mount Lavinia"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 transition-all bg-slate-50/50 focus:bg-white resize-none"
                  />
                </div>
              </div>

              {/* District, Delivery City & Date of Birth */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    District (Sri Lanka)
                  </label>
                  <select
                    value={formData.district}
                    onChange={(e) => setFormData({ ...formData, district: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 transition-all bg-white cursor-pointer"
                  >
                    {SRI_LANKA_DISTRICTS.map((dist) => (
                      <option key={dist} value={dist}>
                        {dist}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                    <span>Delivery Town (Fardar)</span>
                    <span className="text-[10px] text-cyan-600 font-bold">Network</span>
                  </label>
                  <select
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 transition-all bg-white cursor-pointer"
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

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Date of Birth
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={formData.dob}
                      onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 transition-all bg-slate-50/50 focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Change Password (Optional) */}
              <div className="pt-4 border-t border-slate-100">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Change Password (leave empty to keep current password)
                </label>
                <div className="relative max-w-sm">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="password"
                    value={formData.newPassword}
                    onChange={(e) => setFormData({ ...formData, newPassword: e.target.value })}
                    placeholder="Enter new password (min. 6 chars)"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 transition-all bg-slate-50/50 focus:bg-white"
                  />
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white font-bold text-xs sm:text-sm transition-all shadow-md shadow-cyan-600/20 flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'Saving Changes...' : 'Save Profile Details'}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 2: MY ORDERS & LIVE TRACKING */}
        {activeTab === 'orders' && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-heading text-lg sm:text-xl font-bold text-slate-900">
                  Order History &amp; Live Courier Tracking
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Track active deliveries in real-time and manage past delivered orders, invoices, and reorders.
                </p>
              </div>
              {customerOrders.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 border border-teal-200 font-bold">
                    {activeOrders.length} Active
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                    {deliveredOrders.length} Delivered
                  </span>
                </div>
              )}
            </div>

            {customerOrders.length === 0 ? (
              <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 shadow-xs space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
                  <Package className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="font-heading text-base font-bold text-slate-800">
                    No orders placed yet
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    You haven't placed any orders with this account yet. Browse our beauty and lifestyle catalogue to get started!
                  </p>
                </div>
                <div>
                  <Link
                    to="/shop"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs transition-colors"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>Start Shopping</span>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-10">
                {/* SECTION 1: ACTIVE DELIVERIES (Expanded by Default) */}
                {activeOrders.length > 0 && (
                  <section className="space-y-4">
                    <div className="flex items-center gap-2">
                      <Truck className="w-4 h-4 text-teal-600" />
                      <h3 className="font-heading text-base font-bold text-slate-900">
                        Active Deliveries ({activeOrders.length})
                      </h3>
                    </div>

                    <div className="space-y-5">
                      {activeOrders.map((order) => {
                        const currentStage = getStageIndex(order.status);
                        const isCancelled = (order.status || '').toLowerCase().includes('cancel');
                        const waybill = order.waybillNumber || order.trackingNumber || '';
                        const createdDate = getOrderCreatedDate(order);
                        const orderedDateStr = formatShortDate(createdDate, order.date || 'Recent');
                        const estDeliveryRange = getEstimatedDeliveryRange(order);
                        const orderTotal = computeOrderTotal(order);

                        return (
                          <div
                            key={order.id}
                            className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                          >
                            {/* Order Header Summary */}
                            <div className="p-5 sm:p-6 bg-slate-50/70 border-b border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono font-extrabold text-sm sm:text-base text-slate-900">
                                    #{order.id}
                                  </span>
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                      isCancelled
                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                        : order.status === 'Partially Shipped'
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-teal-50 text-teal-700 border-teal-200'
                                    }`}
                                  >
                                    {order.status || 'Processing'}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                                  <span>
                                    Ordered on <strong className="text-slate-700">{orderedDateStr}</strong>
                                  </span>
                                  {!isCancelled && (
                                    <>
                                      <span className="text-slate-300">•</span>
                                      <span className="text-teal-700 font-semibold">
                                        Est. Delivery: {estDeliveryRange}
                                      </span>
                                    </>
                                  )}
                                  <span className="text-slate-300">•</span>
                                  <span>
                                    Payment: <strong className="text-slate-700">{order.paymentMethod || 'Cash on Delivery'}</strong>
                                  </span>
                                </div>
                              </div>

                              <div className="md:text-right">
                                <span className="text-[11px] text-slate-400 block uppercase font-semibold tracking-wider">
                                  Total Amount
                                </span>
                                <span className="font-heading font-extrabold text-lg text-teal-700">
                                  {formatPrice(orderTotal)}
                                </span>
                              </div>
                            </div>

                            {/* Live 5-Step Courier Tracking Stepper */}
                            <div className="p-5 sm:p-6 border-b border-slate-100 bg-white">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                                <div className="flex items-center gap-2">
                                  <Truck className="w-4 h-4 text-teal-600" />
                                  <h4 className="font-heading text-xs font-bold text-slate-800 uppercase tracking-wider">
                                    Real-Time Courier Tracking ({order.courierPartner || 'Fardar Express Domestic (FED)'})
                                  </h4>
                                </div>

                                {waybill && (
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs text-slate-500">Waybill No:</span>
                                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 font-mono text-xs font-bold text-slate-800 border border-slate-200">
                                      <span>{waybill}</span>
                                      <button
                                        type="button"
                                        onClick={() => handleCopyWaybill(waybill)}
                                        className="text-slate-400 hover:text-slate-700 cursor-pointer ml-1"
                                        title="Copy Waybill #"
                                      >
                                        {copiedWaybill === waybill ? (
                                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                                        ) : (
                                          <Copy className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                    <a
                                      href="https://www.fdedomestic.com/#track"
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-700 text-xs font-semibold border border-teal-200 transition-colors shadow-2xs"
                                    >
                                      <span>Live Tracking</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  </div>
                                )}
                              </div>

                              {order.fardarDeliveryStatus && (
                                <div className="mb-4 p-3 rounded-xl bg-teal-50/70 border border-teal-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <div className="flex items-center gap-2 text-teal-900 font-semibold">
                                    <span className="w-2 h-2 rounded-full bg-teal-500 animate-pulse" />
                                    <span>Fardar Courier Status:</span>
                                    <span className="px-2 py-0.5 rounded-md bg-white border border-teal-200 font-bold text-teal-800 shadow-2xs">
                                      {order.fardarDeliveryStatus}
                                    </span>
                                  </div>
                                  {order.fardarLastUpdate && (
                                    <span className="text-[11px] text-slate-500">
                                      Last updated: {order.fardarLastUpdate}
                                    </span>
                                  )}
                                </div>
                              )}

                              {isCancelled ? (
                                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-800 text-xs flex items-center gap-2">
                                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                                  <span>This order has been cancelled. If you have questions, please reach out to customer support.</span>
                                </div>
                              ) : (
                                <div className="relative pt-2 pb-1">
                                  <div className="grid grid-cols-5 gap-1 sm:gap-2">
                                    {trackingSteps.map((step, idx) => {
                                      const isPassed = currentStage >= idx;
                                      const isCurrent = currentStage === idx;

                                      return (
                                        <div key={step.label} className="flex flex-col items-center text-center">
                                          <div
                                            className={`w-7 h-7 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-bold text-[11px] sm:text-xs transition-all ${
                                              isPassed
                                                ? 'bg-teal-600 text-white shadow-xs ring-4 ring-teal-100'
                                                : 'bg-slate-100 text-slate-400'
                                            }`}
                                          >
                                            {isPassed ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                                          </div>
                                          <span
                                            className={`text-[10px] sm:text-xs font-bold mt-2 leading-tight ${
                                              isCurrent
                                                ? 'text-teal-800'
                                                : isPassed
                                                ? 'text-slate-800'
                                                : 'text-slate-400'
                                            }`}
                                          >
                                            {step.label}
                                          </span>
                                          <span className="hidden md:inline text-[9px] text-slate-400 mt-0.5">
                                            {step.desc}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Active Order Itemized List */}
                            <div className="p-5 sm:p-6 space-y-3">
                              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                                Items in this order ({order.products?.length || 0})
                              </h4>
                              {order.status === 'Partially Shipped' && (
                                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2">
                                  <Clock className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                                  <span>
                                    In-stock items have been dispatched. Any item marked <span className="inline-block px-2 py-0.5 rounded-full bg-red-600 text-white font-bold text-[10px] mx-0.5">Pending Restock</span> will be delivered as soon as stock arrives.
                                  </span>
                                </div>
                              )}
                              <div className="divide-y divide-slate-100">
                                {(order.products || []).map((item, pIdx) => {
                                  const { baseTitle, variantText, qty, unitPrice } = parseOrderItemDisplay(item);
                                  return (
                                    <div key={pIdx} className="py-3 flex items-center justify-between gap-4">
                                      <div className="flex items-center gap-3 min-w-0">
                                        {item.image ? (
                                          <img
                                            src={item.image}
                                            alt={baseTitle}
                                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                                          />
                                        ) : (
                                          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                                            <Package className="w-5 h-5" />
                                          </div>
                                        )}
                                        <div className="min-w-0">
                                          <p className="text-xs sm:text-sm font-bold text-slate-800 line-clamp-1">
                                            {baseTitle}
                                          </p>
                                          <p className="text-[11px] text-slate-500">
                                            Qty: <span className="font-bold text-slate-700">{qty}</span>
                                            {variantText && ` • ${variantText}`}
                                          </p>
                                          {item.fulfillmentStatus === 'Pending Restock' && (
                                            <span className="inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold shadow-2xs">
                                              <Clock className="w-3 h-3" />
                                              <span>Pending Restock (Will be sent next)</span>
                                            </span>
                                          )}
                                          {['Dispatched', 'Shipped', 'Delivered'].includes(item.fulfillmentStatus) && (
                                            <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                                              <Check className="w-3 h-3" />
                                              <span>
                                                Dispatched{item.waybillNumber ? ` • Waybill #${item.waybillNumber}` : ''}
                                              </span>
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="text-right shrink-0">
                                        <span className="text-xs sm:text-sm font-bold text-slate-800">
                                          {formatPrice(unitPrice * qty)}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              {order.address && (
                                <div className="pt-3 border-t border-slate-100 flex items-start gap-2 text-xs text-slate-500">
                                  <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                                  <span>
                                    Delivering to: <strong className="text-slate-700">{order.customer || currentCustomer.name}</strong> • {order.address} {order.phone && `(${order.phone})`}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* SECTION 2: PAST DELIVERED ORDERS (Collapsed Accordion by Default) */}
                {deliveredOrders.length > 0 && (
                  <section className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <h3 className="font-heading text-base font-bold text-slate-900">
                          Past Delivered Orders ({deliveredOrders.length})
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={handleToggleExpandAllDelivered}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-teal-300 text-xs font-bold text-slate-700 hover:text-teal-700 transition-colors cursor-pointer shadow-2xs"
                      >
                        {allDeliveredExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>Collapse All</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>Expand All</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="space-y-3">
                      {deliveredOrders.map((order) => {
                        const isExpanded = expandedDeliveredIds.includes(order.id);
                        const items = Array.isArray(order.products) ? order.products : [];
                        const totalItemCount = items.reduce(
                          (sum, it) => sum + Math.max(1, Number(it?.qty || it?.quantity) || 1),
                          0
                        );
                        const previewThumbs = items.slice(0, 3);
                        const namesPreview = items
                          .map((it) => parseOrderItemDisplay(it).baseTitle)
                          .join(', ');
                        const createdDate = getOrderCreatedDate(order);
                        const deliveredDate = getOrderDeliveredDate(order);
                        const orderedDateStr = formatShortDate(createdDate, order.date || 'Recent');
                        const deliveredDateStr = formatShortDate(deliveredDate, orderedDateStr);
                        const transitDuration = getTransitDurationLabel(order);
                        const totalPaid = computeOrderTotal(order);
                        const waybill = order.waybillNumber || order.trackingNumber || '';
                        const supportMsg = encodeURIComponent(
                          `Hello HAVEITALL.lk, I need support regarding my delivered order #${order.id}.`
                        );

                        return (
                          <div
                            key={order.id}
                            className={`bg-white rounded-2xl border transition-all overflow-hidden ${
                              isExpanded
                                ? 'border-emerald-200 shadow-sm'
                                : 'border-slate-200 hover:border-slate-300 shadow-2xs'
                            }`}
                          >
                            {/* Collapsed Accordion Header Row */}
                            <div
                              onClick={() => toggleDeliveredExpand(order.id)}
                              className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer hover:bg-slate-50/70 transition-colors"
                            >
                              {/* Left: Order ID, Delivered Badge, Transit Pill, Dates */}
                              <div className="space-y-1.5 min-w-0 lg:w-[32%]">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono font-extrabold text-sm text-slate-900">
                                    #{order.id}
                                  </span>
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Delivered</span>
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-bold">
                                    {transitDuration}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  Ordered: <strong className="text-slate-700">{orderedDateStr}</strong>{' '}
                                  <span className="text-emerald-600 font-bold">→</span>{' '}
                                  Delivered: <strong className="text-emerald-700">{deliveredDateStr}</strong>
                                </p>
                              </div>

                              {/* Middle: Overlapping Mini Thumbnails + Item Count + Names Preview */}
                              <div className="flex items-center gap-3 min-w-0 lg:flex-1">
                                <div className="flex items-center -space-x-2 shrink-0">
                                  {previewThumbs.length > 0 ? (
                                    previewThumbs.map((it, tIdx) =>
                                      it?.image ? (
                                        <img
                                          key={tIdx}
                                          src={it.image}
                                          alt=""
                                          className="w-9 h-9 rounded-lg object-cover ring-2 ring-white border border-slate-200 bg-white"
                                        />
                                      ) : (
                                        <div
                                          key={tIdx}
                                          className="w-9 h-9 rounded-lg bg-slate-100 ring-2 ring-white border border-slate-200 text-slate-400 flex items-center justify-center"
                                        >
                                          <Package className="w-4 h-4" />
                                        </div>
                                      )
                                    )
                                  ) : (
                                    <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center">
                                      <Package className="w-4 h-4" />
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-bold text-slate-800">
                                    {totalItemCount} item{totalItemCount !== 1 ? 's' : ''}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {namesPreview || 'Order Items'}
                                  </p>
                                </div>
                              </div>

                              {/* Right: Total Paid + Reorder + View Details */}
                              <div className="flex items-center justify-between lg:justify-end gap-2.5 sm:gap-3 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100 shrink-0">
                                <div className="lg:text-right mr-1">
                                  <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
                                    Total Paid
                                  </span>
                                  <span className="font-heading font-extrabold text-sm sm:text-base text-slate-900">
                                    {formatPrice(totalPaid)}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleReorderAll(order);
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Reorder</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleDeliveredExpand(order.id);
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                                >
                                  <span>{isExpanded ? 'Hide' : 'View Details'}</span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>

                            {/* Expanded Drawer */}
                            {isExpanded && (
                              <div className="border-t border-slate-200/80">
                                {/* Emerald-Tinted Delivery Confirmation Strip */}
                                <div className="px-4 sm:px-5 py-3.5 bg-emerald-50/80 border-b border-emerald-100 flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-xs">
                                  <div className="flex items-start sm:items-center gap-2 text-emerald-900">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                                    <span>
                                      <strong>Order Placed:</strong> {formatDateTime(createdDate, orderedDateStr)}{' '}
                                      <span className="font-bold">→</span>{' '}
                                      <strong>Delivered:</strong> {formatDateTime(deliveredDate, deliveredDateStr)} via{' '}
                                      <strong className="text-emerald-800">{order.courierPartner || 'Fardar Express Domestic (FED)'}</strong>
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                                    {waybill && (
                                      <button
                                        type="button"
                                        onClick={() => handleCopyWaybill(waybill)}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-emerald-200 font-mono text-[11px] font-bold text-emerald-800 hover:bg-emerald-100/60 cursor-pointer"
                                        title="Copy Waybill Number"
                                      >
                                        <span>Waybill #{waybill}</span>
                                        {copiedWaybill === waybill ? (
                                          <Check className="w-3 h-3 text-emerald-600" />
                                        ) : (
                                          <Copy className="w-3 h-3 text-emerald-600" />
                                        )}
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() => setDeliveryLogOrder(order)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-100/60 text-[11px] font-bold cursor-pointer"
                                    >
                                      <FileText className="w-3 h-3" />
                                      <span>Delivery Log</span>
                                    </button>
                                  </div>
                                </div>

                                {/* Purchased Items List with Write a Review & Buy Again */}
                                <div className="p-4 sm:p-5 divide-y divide-slate-100">
                                  {items.map((item, idx) => {
                                    const { baseTitle, variantText, qty, unitPrice } = parseOrderItemDisplay(item);
                                    return (
                                      <div
                                        key={idx}
                                        className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                      >
                                        <div className="flex items-center gap-3 min-w-0">
                                          {item.image ? (
                                            <img
                                              src={item.image}
                                              alt={baseTitle}
                                              className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                                            />
                                          ) : (
                                            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                                              <Package className="w-5 h-5" />
                                            </div>
                                          )}
                                          <div className="min-w-0">
                                            <p className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-1">
                                              {baseTitle}
                                            </p>
                                            <p className="text-[11px] text-slate-500">
                                              Qty: <strong className="text-slate-700">{qty}</strong>
                                              {variantText && ` • ${variantText}`}
                                              {' • '}
                                              <span className="font-bold text-slate-800">
                                                {formatPrice(unitPrice * qty)}
                                              </span>
                                            </p>
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0 sm:ml-auto">
                                          <button
                                            type="button"
                                            onClick={() => handleOpenReviewModal(item, order)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold transition-colors cursor-pointer"
                                          >
                                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                                            <span>Write a Review</span>
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() => handleBuyAgainItem(item)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 text-[11px] font-bold transition-colors cursor-pointer"
                                          >
                                            <ShoppingBag className="w-3.5 h-3.5" />
                                            <span>Buy Again</span>
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>

                                {/* Past-Tense Delivered Footer */}
                                <div className="px-4 sm:px-5 py-3.5 bg-slate-50/80 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                                  <div className="flex items-start gap-2 text-slate-600">
                                    <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                    <span>
                                      Delivered to: <strong className="text-slate-800">{order.customer || currentCustomer.name}</strong> • {order.address || 'Sri Lanka'}{order.phone ? ` (${order.phone})` : ''}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => downloadOrderInvoice(order, settings, formatPrice)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-[11px] cursor-pointer shadow-2xs"
                                    >
                                      <Download className="w-3.5 h-3.5 text-teal-600" />
                                      <span>Download Invoice</span>
                                    </button>

                                    <a
                                      href={`https://wa.me/${supportWhatsAppPhone}?text=${supportMsg}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-2xs"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                      <span>WhatsApp Support</span>
                                    </a>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Delivery Log Modal */}
      {deliveryLogOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setDeliveryLogOrder(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-heading text-base font-bold text-slate-900">
                  Delivery Log — #{deliveryLogOrder.id}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {deliveryLogOrder.courierPartner || 'Fardar Express Domestic (FED)'}
                  {deliveryLogOrder.waybillNumber ? ` • Waybill #${deliveryLogOrder.waybillNumber}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeliveryLogOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {buildOrderDeliveryLog(deliveryLogOrder).map((entry, idx, arr) => (
                <div key={idx} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 mt-1 shrink-0" />
                    {idx < arr.length - 1 && <span className="w-0.5 flex-1 bg-emerald-200 my-1" />}
                  </div>
                  <div className="pb-2">
                    <p className="text-xs font-bold text-slate-900">{entry.title}</p>
                    <p className="text-[11px] font-mono text-teal-700 mt-0.5">{entry.timestamp}</p>
                    <p className="text-xs text-slate-500 mt-1">{entry.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Write a Review Modal */}
      {reviewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setReviewTarget(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3 min-w-0">
                {reviewTarget.image ? (
                  <img
                    src={reviewTarget.image}
                    alt={reviewTarget.productName}
                    className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                    <Package className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="font-heading text-base font-bold text-slate-900 truncate">
                    Review Item
                  </h3>
                  <p className="text-xs text-slate-500 truncate">{reviewTarget.productName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitOrderReview} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Your Rating</label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      className="p-1 cursor-pointer focus:outline-none"
                    >
                      <Star
                        className={`w-6 h-6 transition-colors ${
                          star <= reviewRating ? 'text-amber-400 fill-amber-400' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-xs font-bold text-slate-600">{reviewRating} / 5</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Share Your Experience *
                </label>
                <textarea
                  rows={4}
                  required
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="How did you like the product quality, packaging, and results?"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-teal-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReview}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {isSubmittingReview ? 'Submitting...' : 'Submit Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

