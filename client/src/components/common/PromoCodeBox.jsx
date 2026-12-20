import React, { useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { Check, Tag, X } from 'lucide-react';

export const PromoCodeBox = () => {
  const {
    appliedCoupon,
    couponEvaluation,
    couponDiscountAmount,
    applyCouponCode,
    removeAppliedCoupon,
    formatPrice
  } = useStore();

  const [codeInput, setCodeInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [isApplying, setIsApplying] = useState(false);

  const handleApply = async () => {
    if (!codeInput.trim() || isApplying) return;
    setCouponError('');
    setIsApplying(true);
    try {
      const res = await applyCouponCode(codeInput);
      if (res.success) {
        setCodeInput('');
      } else {
        setCouponError(res.error || 'Invalid coupon code.');
      }
    } finally {
      setIsApplying(false);
    }
  };

  const getScopeNote = (coupon) => {
    if (!coupon) return '';
    if (coupon.scope === 'product') return 'Selected Product(s)';
    if (coupon.scope === 'brand' && Array.isArray(coupon.targetBrands) && coupon.targetBrands.length > 0) {
      return `Brand: ${coupon.targetBrands.join(', ')}`;
    }
    if (coupon.scope === 'category' && Array.isArray(coupon.targetCategories) && coupon.targetCategories.length > 0) {
      return `Category: ${coupon.targetCategories.join(', ')}`;
    }
    return 'Storewide';
  };

  return (
    <div className="space-y-2">
      <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
        <Tag className="w-3.5 h-3.5 text-cyan-600" />
        <span>Promo / Coupon Code</span>
      </label>

      {appliedCoupon ? (
        <div
          className={`p-3 rounded-xl border text-xs space-y-1 ${
            couponEvaluation?.valid
              ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono tracking-wide">{appliedCoupon.code}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/80 border border-current/15 font-semibold">
                {getScopeNote(appliedCoupon)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCouponError('');
                removeAppliedCoupon();
              }}
              className="text-[11px] font-bold text-slate-500 hover:text-rose-600 inline-flex items-center gap-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>
          {couponEvaluation?.valid ? (
            <p className="text-[11px] text-emerald-700 font-medium">
              Saving {formatPrice(couponDiscountAmount)} (
              {appliedCoupon.discountType === 'fixed'
                ? `${formatPrice(appliedCoupon.discountValue)} off`
                : `${appliedCoupon.discountValue}% off`}
              )
            </p>
          ) : (
            <p className="text-[11px] text-amber-800 font-medium">
              {couponEvaluation?.reason || 'Not applicable to current bag items.'}
            </p>
          )}
        </div>
      ) : (
        <div className="flex gap-2">
          <input
            type="text"
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value.toUpperCase());
              if (couponError) setCouponError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleApply();
              }
            }}
            placeholder="Enter coupon code"
            className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 font-mono uppercase bg-white"
          />
          <button
            type="button"
            onClick={handleApply}
            disabled={isApplying || !codeInput.trim()}
            className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isApplying ? 'Checking...' : 'Apply'}
          </button>
        </div>
      )}

      {couponError && (
        <p className="text-[11px] text-rose-600 font-medium">{couponError}</p>
      )}
    </div>
  );
};
