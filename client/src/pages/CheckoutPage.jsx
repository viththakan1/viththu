import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { PromoCodeBox } from '../components/common/PromoCodeBox';
import { FARDAR_CITIES_BY_DISTRICT } from '../utils/fardarCities';
import { SRI_LANKA_DISTRICTS } from '../utils/sriLankaDistricts';
import { GoogleContinueButton } from '../components/common/GoogleContinueButton';
import {
  sanitizeNameInput,
  sanitizePhoneInput,
  validateName,
  validateEmail,
  validatePhone
} from '../utils/formValidation';
import {
  CheckCircle2,
  CreditCard,
  Truck,
  MessageSquare,
  ShieldCheck,
  Building,
  ArrowRight,
  ChevronLeft,
  Copy,
  Check,
  Loader2
} from 'lucide-react';

export const CheckoutPage = () => {
  const {
    cart,
    cartSubtotal,
    couponDiscountAmount = 0,
    appliedCoupon,
    formatPrice,
    settings,
    createOrder,
    getWhatsAppCartLink,
    showToast,
    currentCustomer
  } = useStore();

  const navigate = useNavigate();

  // Form State
  const [formData, setFormData] = useState({
    fullName: sanitizeNameInput(currentCustomer?.name || ''),
    phone: sanitizePhoneInput(currentCustomer?.telephone1 || currentCustomer?.phone1 || currentCustomer?.phone2 || ''),
    phone2: sanitizePhoneInput(currentCustomer?.telephone2 || currentCustomer?.phone2 || ''),
    email: currentCustomer?.email || '',
    address: currentCustomer?.address || '',
    district: currentCustomer?.district || 'Colombo',
    city: currentCustomer?.city || currentCustomer?.district || 'Colombo',
    notes: '',
    paymentMethod: 'Cash on Delivery'
  });

  const [fieldErrors, setFieldErrors] = useState({});

  // Auto populate if customer signs in while on checkout
  useEffect(() => {
    if (currentCustomer) {
      setFormData(prev => ({
        ...prev,
        fullName: prev.fullName || sanitizeNameInput(currentCustomer.name || ''),
        phone: prev.phone || sanitizePhoneInput(currentCustomer.telephone1 || currentCustomer.phone1 || ''),
        phone2: prev.phone2 || sanitizePhoneInput(currentCustomer.telephone2 || currentCustomer.phone2 || ''),
        email: prev.email || currentCustomer.email || '',
        address: prev.address || currentCustomer.address || '',
        district: prev.district || currentCustomer.district || 'Colombo',
        city: prev.city || currentCustomer.city || currentCustomer.district || 'Colombo'
      }));
    }
  }, [currentCustomer]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [copiedBank, setCopiedBank] = useState(false);

  const discountAmount = Math.min(cartSubtotal, Number(couponDiscountAmount) || 0);
  const isFreeShipping = cartSubtotal >= (settings.freeShippingThreshold || 10000);
  const shippingAmount = isFreeShipping || cartSubtotal === 0 ? 0 : (settings.standardShippingRate || 450);
  const grandTotal = Math.max(0, cartSubtotal - discountAmount) + shippingAmount;

  if (isSubmitting) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center space-y-4">
        <div className="w-12 h-12 border-4 border-cyan-600 border-t-transparent rounded-full animate-spin mx-auto" />
        <h2 className="font-heading text-xl font-bold text-slate-800">Processing Your Order...</h2>
        <p className="text-xs text-slate-500">Generating courier waybill and confirming dispatch details.</p>
      </div>
    );
  }

  if (cart.length === 0 && !confirmedOrder) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="font-heading text-2xl font-bold text-slate-800">Your bag is currently empty</h2>
        <p className="text-xs text-slate-500">Please add items to your cart before proceeding to checkout.</p>
        <Link to="/shop" className="inline-block px-6 py-2.5 rounded-xl bg-cyan-600 text-white font-semibold text-xs">
          Browse Catalog
        </Link>
      </div>
    );
  }

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    let nextValue = value;
    if (name === 'fullName') {
      nextValue = sanitizeNameInput(value);
    } else if (name === 'phone' || name === 'phone2') {
      nextValue = sanitizePhoneInput(value);
    }
    setFormData(prev => ({ ...prev, [name]: nextValue }));
    if (fieldErrors[name]) {
      setFieldErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const validateCheckoutField = (field, value) => {
    if (field === 'fullName') return validateName(value, 'Full Name');
    if (field === 'phone') return validatePhone(value, { required: true, label: 'Telephone No 1' });
    if (field === 'phone2') return validatePhone(value, { required: false, label: 'Telephone No 2' });
    if (field === 'email') return validateEmail(value, { required: true, label: 'Email address' });
    return '';
  };

  const handleFieldBlur = (field) => {
    const err = validateCheckoutField(field, formData[field]);
    setFieldErrors(prev => ({ ...prev, [field]: err }));
  };

  const handleCopyBank = () => {
    const b = settings?.bankDetails || {};
    navigator.clipboard.writeText(
      `${b.bank || 'Bank of Ceylon'}\nA/C: ${b.accountNumber || '7745120098765432'}\nName: ${b.accountName || 'HAVEITALL (Pvt) Ltd'}\nBranch: ${b.branch || 'Colombo'}`
    );
    setCopiedBank(true);
    showToast('Bank details copied to clipboard!');
    setTimeout(() => setCopiedBank(false), 2500);
  };

  const handleSubmitOrder = async (e) => {
    e.preventDefault();

    const nameErr = validateName(formData.fullName, 'Full Name');
    const phoneErr = validatePhone(formData.phone, { required: true, label: 'Telephone No 1' });
    const phone2Err = validatePhone(formData.phone2, { required: false, label: 'Telephone No 2' });
    const emailErr = validateEmail(formData.email, { required: true, label: 'Email address' });

    if (nameErr || phoneErr || phone2Err || emailErr) {
      setFieldErrors({ fullName: nameErr, phone: phoneErr, phone2: phone2Err, email: emailErr });
      showToast(nameErr || phoneErr || phone2Err || emailErr, 'error');
      return;
    }

    if (!formData.address.trim() || !formData.district || !formData.city) {
      showToast('Please fill in your delivery address, district, and city.', 'error');
      return;
    }

    setIsSubmitting(true);

    try {
      const order = await createOrder({
        customer: formData.fullName.trim(),
        phone: formData.phone.trim(),
        telephone1: formData.phone.trim(),
        telephone2: formData.phone2.trim(),
        email: formData.email.trim() || currentCustomer?.email || '',
        customerId: currentCustomer?.id || null,
        customerEmail: currentCustomer?.email || formData.email.trim() || '',
        rawAddress: formData.address.trim(),
        address: `${formData.address.trim()}, ${formData.city}`,
        district: formData.district,
        city: formData.city,
        products: cart.map(item => ({
          id: item.product?.id,
          name: `${item.product?.name || 'Product'} (${item.size || 'Standard'}, ${item.color || 'Standard'})`,
          qty: Number(item.quantity) || 1,
          price: Number(item.product?.price) || 0,
          image: item.product?.image || (Array.isArray(item.product?.images) && item.product.images[0]) || ''
        })),
        total: grandTotal,
        subtotal: cartSubtotal,
        discount: discountAmount,
        couponCode: discountAmount > 0 ? (appliedCoupon?.code || '') : '',
        shipping: shippingAmount,
        paymentMethod: formData.paymentMethod,
        notes: formData.notes
      });

      setConfirmedOrder(order);
      window.scrollTo(0, 0);
    } catch (err) {
      console.error('Order creation error:', err);
      showToast(err?.message || 'Failed to place order. Please try again.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Order Confirmation Success View (Clean Customer Summary without internal Shipping Waybill)
  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-md">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
            Order Placed Successfully
          </span>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
            Thank You, {confirmedOrder.customer}!
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            We have received your order <strong className="font-mono text-slate-800">{confirmedOrder.id}</strong> and will confirm dispatch details with you shortly.
          </p>
        </div>

        {/* Bank Transfer Alert Notice if Applicable */}
        {confirmedOrder.paymentMethod === 'Bank Transfer' && (
          <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 text-xs text-amber-900 space-y-1 text-left shadow-xs">
            <p className="font-bold flex items-center gap-1.5">
              <span>⚠️ Bank Transfer Required to Finalize Dispatch</span>
            </p>
            <p>
              Please transfer <strong>{formatPrice(confirmedOrder.total)}</strong> to Bank of Ceylon A/C <strong>{settings?.bankDetails?.accountNumber || '88392019'}</strong> and WhatsApp the deposit receipt quoting order <strong>{confirmedOrder.id}</strong>.
            </p>
          </div>
        )}

        {/* Customer Order Summary Card */}
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden text-xs">
          <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] text-slate-400 block">Order Reference</span>
              <span className="font-mono font-extrabold text-sm text-slate-900">{confirmedOrder.id}</span>
            </div>
            <div className="text-right">
              <span className="text-[11px] text-slate-400 block">Status</span>
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-cyan-100 text-cyan-800 font-bold text-[11px]">
                {confirmedOrder.status || 'Processing'}
              </span>
            </div>
          </div>

          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100 text-slate-600">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Recipient</span>
                <p className="font-bold text-slate-900 mt-0.5">{confirmedOrder.customer}</p>
                <p className="font-mono text-slate-700">{confirmedOrder.phone}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Delivery Destination</span>
                <p className="text-slate-700 mt-0.5">{confirmedOrder.address}</p>
                <p className="text-slate-500 mt-0.5">Payment: <strong className="text-slate-800">{confirmedOrder.paymentMethod}</strong></p>
              </div>
            </div>

            {Array.isArray(confirmedOrder.products) && confirmedOrder.products.length > 0 && (
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Ordered Items ({confirmedOrder.products.length})
                </h3>
                <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl overflow-hidden">
                  {confirmedOrder.products.map((item, idx) => (
                    <div key={idx} className="p-3 flex items-center justify-between gap-3 bg-white">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{item.name}</p>
                        <p className="text-[11px] text-slate-400">Qty: {item.qty || 1} × {formatPrice(item.price || 0)}</p>
                      </div>
                      <span className="font-bold text-slate-900 shrink-0">
                        {formatPrice((Number(item.price) || 0) * (Number(item.qty) || 1))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-slate-100 pt-3 space-y-1.5 text-slate-600">
              {confirmedOrder.subtotal !== undefined && (
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-semibold text-slate-900">{formatPrice(confirmedOrder.subtotal)}</span>
                </div>
              )}
              {Number(confirmedOrder.discount) > 0 && (
                <div className="flex justify-between text-emerald-600 font-medium">
                  <span>Promo Discount{confirmedOrder.couponCode ? ` (${confirmedOrder.couponCode})` : ''}</span>
                  <span>-{formatPrice(confirmedOrder.discount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Delivery</span>
                <span className="font-semibold text-slate-900">
                  {Number(confirmedOrder.shipping) === 0 ? (
                    <span className="text-emerald-600 font-bold uppercase">Free</span>
                  ) : (
                    formatPrice(confirmedOrder.shipping || 0)
                  )}
                </span>
              </div>
              <div className="border-t border-slate-200 pt-2.5 flex justify-between text-sm font-extrabold text-slate-900">
                <span>Total Amount</span>
                <span className="text-cyan-700">{formatPrice(confirmedOrder.total)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Post-Checkout "Save details with Google" prompt for Guest Shoppers */}
        {!currentCustomer && (
          <div className="bg-[#FAF7F2] border border-[#E8E0D4] rounded-3xl p-5 sm:p-6 text-center space-y-3 shadow-xs">
            <h3 className="font-heading text-sm sm:text-base font-bold text-[#1E1C1A]">
              Save your delivery details for faster checkout next time
            </h3>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Link this order to your Google account in one tap so your address, district, and contact numbers are saved automatically.
            </p>
            <div className="pt-1 flex justify-center">
              <GoogleContinueButton
                pendingDeliveryProfile={{
                  address: confirmedOrder.rawAddress || confirmedOrder.address,
                  district: confirmedOrder.district || confirmedOrder.city,
                  phone1: confirmedOrder.telephone1 || confirmedOrder.phone,
                  phone2: confirmedOrder.telephone2 || ''
                }}
              />
            </div>
          </div>
        )}

        {/* Bottom Navigation */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4 print:hidden">
          <Link
            to={`/track-order?order=${encodeURIComponent(confirmedOrder.id)}&contact=${encodeURIComponent(confirmedOrder.phone || confirmedOrder.email || '')}`}
            className="px-6 py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow-md shadow-cyan-600/20 transition-colors text-center"
          >
            Track Order Status
          </Link>
          <Link
            to="/shop"
            className="px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-md transition-colors text-center"
          >
            Continue Shopping
          </Link>
          <Link
            to="/"
            className="px-6 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs transition-colors text-center"
          >
            Return to Homepage
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-6 flex items-center gap-2 text-xs text-slate-500">
        <Link to="/cart" className="inline-flex items-center gap-1 hover:text-cyan-700">
          <ChevronLeft className="w-4 h-4" />
          <span>Back to Bag</span>
        </Link>
      </div>

      <h1 className="font-heading text-3xl font-bold text-slate-900 mb-8">
        Checkout & Delivery
      </h1>

      <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left: Customer Info & Payment Options */}
        <div className="lg:col-span-7 space-y-8">
          {/* Section 1: Delivery Details */}
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Truck className="w-5 h-5 text-cyan-600" />
              <h2 className="font-heading text-lg font-bold text-slate-900">
                1. Delivery Information
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  name="fullName"
                  value={formData.fullName}
                  onChange={handleInputChange}
                  onBlur={() => handleFieldBlur('fullName')}
                  placeholder="e.g. Priyantha Jayasuriya"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none ${
                    fieldErrors.fullName
                      ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                      : 'border-slate-200 focus:border-cyan-500'
                  }`}
                />
                {fieldErrors.fullName && (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">{fieldErrors.fullName}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Telephone No 1 (Primary SMS &amp; Courier) *
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={15}
                  required
                  name="phone"
                  value={formData.phone}
                  onChange={handleInputChange}
                  onBlur={() => handleFieldBlur('phone')}
                  placeholder="e.g. 0771234567"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none ${
                    fieldErrors.phone
                      ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                      : 'border-slate-200 focus:border-cyan-500'
                  }`}
                />
                {fieldErrors.phone && (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">{fieldErrors.phone}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Telephone No 2 (Optional Backup)
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={15}
                  name="phone2"
                  value={formData.phone2}
                  onChange={handleInputChange}
                  onBlur={() => handleFieldBlur('phone2')}
                  placeholder="e.g. 0712345678"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none ${
                    fieldErrors.phone2
                      ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                      : 'border-slate-200 focus:border-cyan-500'
                  }`}
                />
                {fieldErrors.phone2 && (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">{fieldErrors.phone2}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address (For Order &amp; Shipping Updates) *
                </label>
                <input
                  type="email"
                  required
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  onBlur={() => handleFieldBlur('email')}
                  placeholder="e.g. priyantha@gmail.com"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none ${
                    fieldErrors.email
                      ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                      : 'border-slate-200 focus:border-cyan-500'
                  }`}
                />
                {fieldErrors.email && (
                  <p className="text-[11px] text-rose-600 mt-1 font-medium">{fieldErrors.email}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Street Address &amp; Apartment/House No. *
                </label>
                <input
                  type="text"
                  required
                  name="address"
                  value={formData.address}
                  onChange={handleInputChange}
                  placeholder="e.g. No. 15, Station Road"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  District *
                </label>
                <select
                  required
                  name="district"
                  value={formData.district}
                  onChange={handleInputChange}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-cyan-500 bg-white font-medium cursor-pointer"
                >
                  {SRI_LANKA_DISTRICTS.map((dist) => (
                    <option key={dist} value={dist}>{dist}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                  <span>City / Delivery Town *</span>
                  <span className="text-[10px] text-cyan-700 font-bold bg-cyan-50 px-2 py-0.5 rounded-md border border-cyan-200">Fardar Cities</span>
                </label>
                <select
                  required
                  name="city"
                  value={formData.city}
                  onChange={handleInputChange}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-cyan-500 bg-white font-medium cursor-pointer shadow-2xs"
                >
                  <option value="">-- Select Fardar Delivery City / Town --</option>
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
                <p className="text-[10px] text-slate-400 mt-1">
                  Verified Sri Lankan destination for Fardar Express Domestic.
                </p>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Order Notes or Custom Instructions (Optional)
                </label>
                <textarea
                  rows="2"
                  name="notes"
                  value={formData.notes}
                  onChange={handleInputChange}
                  placeholder="Gift packing request, special delivery time, or color specifications..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Payment Method */}
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <CreditCard className="w-5 h-5 text-cyan-600" />
              <h2 className="font-heading text-lg font-bold text-slate-900">
                2. Select Payment Method
              </h2>
            </div>

            <div className="space-y-3">
              {/* Cash on Delivery */}
              <label
                className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition-all ${
                  formData.paymentMethod === 'Cash on Delivery'
                    ? 'border-cyan-600 bg-cyan-50/40 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="Cash on Delivery"
                  checked={formData.paymentMethod === 'Cash on Delivery'}
                  onChange={handleInputChange}
                  className="mt-1 accent-cyan-600"
                />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">Cash on Delivery (COD)</span>
                    <span className="text-[10px] bg-cyan-100 text-cyan-800 px-2 py-0.5 rounded font-bold">Islandwide</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Pay securely in cash when the courier delivers the package to your doorstep.
                  </p>
                </div>
              </label>

              {/* Bank Transfer */}
              <label
                className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition-all ${
                  formData.paymentMethod === 'Bank Transfer'
                    ? 'border-cyan-600 bg-cyan-50/40 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="Bank Transfer"
                  checked={formData.paymentMethod === 'Bank Transfer'}
                  onChange={handleInputChange}
                  className="mt-1 accent-cyan-600"
                />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">Direct Bank Transfer (Bank of Ceylon)</span>
                    <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-bold">Slip Upload</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Transfer directly into our Bank of Ceylon corporate account and send us the deposit slip via WhatsApp.
                  </p>

                  {formData.paymentMethod === 'Bank Transfer' && (
                    <div className="mt-3 p-3 bg-white rounded-lg border border-cyan-200 text-xs space-y-1.5">
                      <div className="flex justify-between items-center font-semibold text-slate-800">
                        <span>{settings?.bankDetails?.bank || 'Bank of Ceylon'}</span>
                        <button
                          type="button"
                          onClick={handleCopyBank}
                          className="flex items-center gap-1 text-[11px] text-cyan-700 hover:underline"
                        >
                          {copiedBank ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedBank ? 'Copied' : 'Copy Info'}</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-600">A/C Number: <strong className="font-mono text-slate-900">{settings?.bankDetails?.accountNumber || '7745120098765432'}</strong></p>
                      <p className="text-[11px] text-slate-600">A/C Name: <strong>{settings?.bankDetails?.accountName || 'HAVEITALL (Pvt) Ltd'}</strong></p>
                      <p className="text-[11px] text-slate-600">Branch: {settings?.bankDetails?.branch || 'Colombo'}</p>
                    </div>
                  )}
                </div>
              </label>

              {/* WhatsApp Checkout */}
              <label
                className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition-all ${
                  formData.paymentMethod === 'WhatsApp Direct Pay'
                    ? 'border-cyan-600 bg-cyan-50/40 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="WhatsApp Direct Pay"
                  checked={formData.paymentMethod === 'WhatsApp Direct Pay'}
                  onChange={handleInputChange}
                  className="mt-1 accent-cyan-600"
                />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">Order & Pay via WhatsApp Concierge</span>
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">Fast Track</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Our studio team will contact you directly on WhatsApp to finalize payment & courier dispatch.
                  </p>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Right: Order Summary */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs space-y-6">
            <h3 className="font-heading text-lg font-bold text-slate-900">
              Bag Review ({cart.reduce((a, b) => a + b.quantity, 0)})
            </h3>

            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto pr-2 space-y-3">
              {cart.map((item, idx) => (
                <div key={idx} className="flex gap-3 pt-3 first:pt-0">
                  <img
                    src={item.product.image}
                    alt={item.product.name}
                    className="w-14 h-16 object-cover rounded-lg shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-bold text-slate-900 truncate">
                      {item.product.name}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Size: {item.size} • Color: {item.color} • Qty: {item.quantity}
                    </p>
                    <p className="text-xs font-semibold text-slate-900 mt-1">
                      {formatPrice(item.product.price * item.quantity)}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-100 pt-4">
              <PromoCodeBox />
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-2 text-xs text-slate-600">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-semibold text-slate-900">{formatPrice(cartSubtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600 font-medium">
                  <span>Promo Discount ({appliedCoupon?.code})</span>
                  <span>-{formatPrice(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Islandwide Delivery</span>
                <span className="font-semibold text-slate-900">
                  {shippingAmount === 0 ? <span className="text-emerald-600 font-bold uppercase text-[11px]">Free</span> : formatPrice(shippingAmount)}
                </span>
              </div>
              <div className="border-t border-slate-200 pt-3 flex justify-between text-base font-extrabold text-slate-900">
                <span>Total Due</span>
                <span className="text-cyan-700">{formatPrice(grandTotal)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-4 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-sm shadow-md hover:shadow-cyan-600/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>Confirming Order...</span>
              ) : (
                <>
                  <span>Place Order ({formatPrice(grandTotal)})</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="text-[11px] text-slate-400 text-center flex items-center justify-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Safe & Encrypted 256-bit Checkout</span>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
