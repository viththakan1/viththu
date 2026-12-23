import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  INITIAL_PRODUCTS,
  INITIAL_CATEGORIES,
  INITIAL_BRANDS,
  INITIAL_ORDERS,
  INITIAL_REVIEWS,
  INITIAL_SETTINGS,
  INITIAL_BANNERS,
  INITIAL_MESSAGES,
  INITIAL_VENDORS,
  INITIAL_DROPSHIPPERS
} from '../data/initialData';
import { optimizeProductImage } from '../utils/imageOptimizer';
import { api } from '../services/api';
import { evaluateCouponForCart, normalizeCouponCode } from '../utils/couponHelpers';

const StoreContext = createContext();

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
};

const safeStorageGet = (key, fallback) => {
  try {
    const item = localStorage.getItem(key);
    if (!item || item === 'undefined' || item === 'null') return fallback;
    return JSON.parse(item);
  } catch (err) {
    console.warn(`Error reading ${key} from storage:`, err);
    return fallback;
  }
};

const safeStorageSet = (key, value) => {
  try {
    const serialized = typeof value === 'string' ? value : JSON.stringify(value);
    localStorage.setItem(key, serialized);
  } catch (err) {
    console.warn(`[Storage] Failed to save "${key}" to localStorage:`, err?.message || err);
    // If mobile quota exceeded, clear non-critical caches so user cart & state keep working
    try {
      if (key !== 'haveitall_cart' && key !== 'haveitall_wishlist') {
        localStorage.removeItem('haveitall_products');
        localStorage.removeItem('haveitall_brands');
      }
    } catch {
      // Ignore fallback errors
    }
  }
};

export const StoreProvider = ({ children }) => {
  const navigate = useNavigate();

  // Hydrated SSR Initial State (prevents empty flashes on brand/category/product pages)
  const ssrData = typeof window !== 'undefined' && window.__INITIAL_DATA__ ? window.__INITIAL_DATA__ : null;

  // Loading state: false if SSR initial data already provided
  const [loading, setLoading] = useState(() => !ssrData?.products?.length && !ssrData?.brandProducts?.length && !ssrData?.product);

  // Products: initialized to SSR products if available, else empty array
  const [products, setProducts] = useState(() => ssrData?.brandProducts || ssrData?.categoryProducts || ssrData?.products || (ssrData?.product ? [ssrData.product] : []));

  // Categories: initialized to SSR categories if available
  const [categories, setCategories] = useState(() => {
    if (ssrData?.categories?.length) return ssrData.categories;
    if (ssrData?.category) return [ssrData.category];
    return [];
  });

  // Brands: initialized to SSR brands if available
  const [brands, setBrands] = useState(() => {
    if (ssrData?.brands?.length) return ssrData.brands;
    if (ssrData?.brand) return [ssrData.brand];
    return [];
  });

  // Settings
  const [settings, setSettings] = useState(() => {
    try {
      const saved = safeStorageGet('haveitall_settings', null);
      const base = saved && typeof saved === 'object' ? saved : {};
      return {
        ...INITIAL_SETTINGS,
        ...base,
        name: base.name || INITIAL_SETTINGS.name || 'HAVEITALL',
        storeName: base.storeName || base.name || INITIAL_SETTINGS.storeName || 'HAVEITALL',
        tagline: base.tagline || INITIAL_SETTINGS.tagline || '100% Authentic Skincare, Cosmetics & Lifestyle Essentials',
        email: base.email || INITIAL_SETTINGS.email || 'buyclicks2020@gmail.com',
        bankDetails: {
          ...(INITIAL_SETTINGS.bankDetails || {}),
          ...(base.bankDetails || {}),
          accountName: base.bankDetails?.accountName || INITIAL_SETTINGS.bankDetails?.accountName || 'HAVEITALL (Pvt) Ltd'
        }
      };
    } catch {
      return INITIAL_SETTINGS;
    }
  });

  // Banners: hydrated from SSR initial data when available for instant above-the-fold render
  const [banners, setBanners] = useState(() => (Array.isArray(ssrData?.banners) ? ssrData.banners : []));

  // Slider Timing Settings (Interval & Transit Time)
  const [sliderSettings, setSliderSettings] = useState(() => {
    const saved = safeStorageGet('haveitall_slider_settings', null);
    return (saved && typeof saved === 'object') ? saved : { interval: 5, transitionDuration: 2 };
  });

  // Waybill Barcode Sticker Sequence Settings (Couriers physical sticker sync)
  const [waybillSettings, setWaybillSettings] = useState(() => {
    const saved = safeStorageGet('haveitall_waybill_settings', null);
    if (saved && typeof saved === 'object') {
      return saved;
    }
    return {
      prefix: 'HAVEITALL-WAYBILL',
      startNumber: 18666200,
      endNumber: 18667000,
      currentNumber: 18666233,
      autoIncrement: true
    };
  });

  // Orders (populated dynamically from MongoDB Atlas)
  const [orders, setOrders] = useState(() => {
    const saved = safeStorageGet('haveitall_orders', null);
    return Array.isArray(saved) ? saved : [];
  });

  // Messages / Inquiries (populated dynamically from MongoDB Atlas)
  const [messages, setMessages] = useState(() => {
    const saved = safeStorageGet('haveitall_messages', null);
    return Array.isArray(saved) ? saved : [];
  });

  // Reviews & Comments (populated dynamically from MongoDB Atlas)
  const [reviews, setReviews] = useState(() => {
    const saved = safeStorageGet('haveitall_reviews', null);
    return Array.isArray(saved) ? saved : INITIAL_REVIEWS;
  });

  // Cart: [{ product, size, color, quantity }]
  const [cart, setCart] = useState(() => {
    const saved = safeStorageGet('haveitall_cart', null);
    return Array.isArray(saved) ? saved : [];
  });

  // Applied promo coupon & Admin coupons list
  const [appliedCoupon, setAppliedCoupon] = useState(() => safeStorageGet('haveitall_applied_coupon', null));
  const [coupons, setCoupons] = useState([]);

  // Wishlist: array of product IDs
  const [wishlist, setWishlist] = useState(() => {
    const saved = safeStorageGet('haveitall_wishlist', null);
    return Array.isArray(saved) ? saved : [];
  });

  // Multi-Vendor State
  const [vendors, setVendors] = useState(() => {
    const saved = safeStorageGet('haveitall_vendors', null);
    return Array.isArray(saved) ? saved : [];
  });

  const [currentVendor, setCurrentVendor] = useState(() => {
    return safeStorageGet('haveitall_current_vendor', null);
  });

  // Dropshipper State
  const [dropshippers, setDropshippers] = useState(() => {
    const saved = safeStorageGet('haveitall_dropshippers', null);
    return Array.isArray(saved) ? saved : [];
  });

  const [currentDropshipper, setCurrentDropshipper] = useState(() => {
    return safeStorageGet('haveitall_current_dropshipper', null);
  });

  // Dropshipper Multi-Product Cart State
  const [dropshipCart, setDropshipCart] = useState(() => {
    const saved = safeStorageGet('haveitall_dropship_cart', []);
    return Array.isArray(saved) ? saved : [];
  });

  // Customer Shopper Authentication State
  const [currentCustomer, setCurrentCustomer] = useState(() => {
    return safeStorageGet('haveitall_current_customer', null);
  });

  // UI state
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [backendConnected, setBackendConnected] = useState(false);

  // Clear any legacy storage keys
  useEffect(() => {
    try {
      [
        'axisx_products', 'axisx_brands', 'axisx_categories', 'axisx_banners',
        'axisx_settings', 'axisx_slider_settings', 'axisx_waybill_settings',
        'axisx_orders', 'axisx_messages', 'axisx_reviews', 'axisx_cart',
        'axisx_wishlist', 'axisx_vendors', 'axisx_current_vendor',
        'axisx_dropshippers', 'axisx_current_dropshipper'
      ].forEach(k => {
        localStorage.removeItem(k);
      });
    } catch {}
  }, []);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const applyServerSettings = useCallback((serverSettings) => {
    if (!serverSettings || typeof serverSettings !== 'object') return;
    setSettings(prev => ({
      ...INITIAL_SETTINGS,
      ...prev,
      ...serverSettings,
      name: serverSettings.name || prev.name || INITIAL_SETTINGS.name || 'HAVEITALL',
      storeName: serverSettings.storeName || serverSettings.name || prev.storeName || INITIAL_SETTINGS.storeName || 'HAVEITALL',
      tagline: serverSettings.tagline || prev.tagline || INITIAL_SETTINGS.tagline || '100% Authentic Skincare, Cosmetics & Lifestyle Essentials',
      email: serverSettings.email || prev.email || 'buyclicks2020@gmail.com',
      bankDetails: {
        ...(INITIAL_SETTINGS.bankDetails || {}),
        ...(prev.bankDetails || {}),
        ...(serverSettings.bankDetails || {}),
        accountName: serverSettings.bankDetails?.accountName || prev.bankDetails?.accountName || 'HAVEITALL (Pvt) Ltd'
      }
    }));
    if (serverSettings.sliderSettings && typeof serverSettings.sliderSettings === 'object') {
      setSliderSettings(prev => ({ ...prev, ...serverSettings.sliderSettings }));
    }
    if (serverSettings.waybillSettings && typeof serverSettings.waybillSettings === 'object') {
      setWaybillSettings(prev => ({ ...prev, ...serverSettings.waybillSettings }));
    }
  }, []);

  // Sync data from MongoDB Atlas Backend (callable on load, after login, and manually)
  const refreshStoreData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const bootstrap = await api.getBootstrap().catch(() => null);
      if (bootstrap && isMountedRef.current) {
        setBackendConnected(true);
        if (Array.isArray(bootstrap.products)) setProducts(bootstrap.products);
        if (Array.isArray(bootstrap.categories)) {
          setCategories(bootstrap.categories.length > 0 ? bootstrap.categories : INITIAL_CATEGORIES);
        }
        if (Array.isArray(bootstrap.brands)) setBrands(bootstrap.brands);
        if (Array.isArray(bootstrap.banners)) setBanners(bootstrap.banners);
        if (Array.isArray(bootstrap.orders)) {
          const sortedOrders = [...bootstrap.orders].sort((a, b) => {
            const dateA = new Date(a.createdAt || a.date || 0).getTime();
            const dateB = new Date(b.createdAt || b.date || 0).getTime();
            return dateB - dateA;
          });
          setOrders(sortedOrders);
        }
        if (Array.isArray(bootstrap.messages)) setMessages(bootstrap.messages);
        if (Array.isArray(bootstrap.reviews)) setReviews(bootstrap.reviews);
        if (Array.isArray(bootstrap.vendors)) setVendors(bootstrap.vendors);
        if (Array.isArray(bootstrap.dropshippers)) setDropshippers(bootstrap.dropshippers);
        if (Array.isArray(bootstrap.coupons)) setCoupons(bootstrap.coupons);
        if (bootstrap.settings) {
          applyServerSettings(bootstrap.settings);
        }
        return true;
      }

      const health = await api.checkHealth().catch(() => null);
      if (health?.status === 'ok' && isMountedRef.current) {
        setBackendConnected(true);

        const [
          prodRes,
          catRes,
          brandRes,
          orderRes,
          bannerRes,
          msgRes,
          setRes,
          venRes,
          dropRes,
          revRes
        ] = await Promise.allSettled([
          api.getProducts(),
          api.getCategories(),
          api.getBrands(),
          api.getOrders(),
          api.getBanners(),
          api.getMessages(),
          api.getSettings(),
          api.getVendors(),
          api.getDropshippers(),
          api.getReviews()
        ]);

        if (isMountedRef.current) {
          if (prodRes.status === 'fulfilled' && Array.isArray(prodRes.value)) setProducts(prodRes.value);
          if (catRes.status === 'fulfilled' && Array.isArray(catRes.value)) setCategories(catRes.value);
          if (brandRes.status === 'fulfilled' && Array.isArray(brandRes.value)) setBrands(brandRes.value);
          if (orderRes.status === 'fulfilled' && Array.isArray(orderRes.value)) {
            const sortedOrders = [...orderRes.value].sort((a, b) => {
              const dateA = new Date(a.createdAt || a.date || 0).getTime();
              const dateB = new Date(b.createdAt || b.date || 0).getTime();
              return dateB - dateA;
            });
            setOrders(sortedOrders);
          }
          if (bannerRes.status === 'fulfilled' && Array.isArray(bannerRes.value)) setBanners(bannerRes.value);
          if (msgRes.status === 'fulfilled' && Array.isArray(msgRes.value)) setMessages(msgRes.value);
          if (setRes.status === 'fulfilled' && setRes.value) applyServerSettings(setRes.value);
          if (venRes.status === 'fulfilled' && Array.isArray(venRes.value)) setVendors(venRes.value);
          if (dropRes.status === 'fulfilled' && Array.isArray(dropRes.value)) setDropshippers(dropRes.value);
          if (revRes.status === 'fulfilled' && Array.isArray(revRes.value)) setReviews(revRes.value);
        }
        return true;
      }
      if (isMountedRef.current) setBackendConnected(false);
      return false;
    } catch (err) {
      if (isMountedRef.current) setBackendConnected(false);
      return false;
    } finally {
      if (isMountedRef.current && !silent) setLoading(false);
    }
  }, [applyServerSettings]);

  // Initial sync on load
  useEffect(() => {
    refreshStoreData();
  }, [refreshStoreData]);

  // Sync to localStorage safely (with base64 stripping for mobile quota protection)
  useEffect(() => {
    if (products.length > 0) {
      try {
        const sanitized = products.map((p) => {
          const isB64Main = p.image && p.image.startsWith('data:');
          return {
            ...p,
            image: isB64Main ? '' : p.image,
            images: Array.isArray(p.images) ? p.images.filter((img) => !img || !img.startsWith('data:')) : []
          };
        });
        safeStorageSet('haveitall_products', sanitized);
      } catch {
        safeStorageSet('haveitall_products', []);
      }
    }
  }, [products]);

  useEffect(() => {
    if (categories.length > 0) safeStorageSet('haveitall_categories', categories);
  }, [categories]);

  useEffect(() => {
    if (brands.length > 0) {
      try {
        const sanitized = brands.map((b) => ({
          ...b,
          logo: (b.logo && b.logo.startsWith('data:')) ? '' : b.logo,
          banner: (b.banner && b.banner.startsWith('data:')) ? '' : b.banner
        }));
        safeStorageSet('haveitall_brands', sanitized);
      } catch {
        safeStorageSet('haveitall_brands', []);
      }
    }
  }, [brands]);

  useEffect(() => {
    safeStorageSet('haveitall_settings', settings);
  }, [settings]);

  useEffect(() => {
    if (banners.length > 0) {
      try {
        const sanitized = (banners || []).map((b) => ({
          ...b,
          image: (b.image && b.image.startsWith('data:') && b.image.length > 50000)
            ? ''
            : b.image
        }));
        safeStorageSet('haveitall_banners', sanitized);
      } catch {
        safeStorageSet('haveitall_banners', []);
      }
    }
  }, [banners]);

  useEffect(() => {
    safeStorageSet('haveitall_slider_settings', sliderSettings);
  }, [sliderSettings]);

  useEffect(() => {
    safeStorageSet('haveitall_waybill_settings', waybillSettings);
  }, [waybillSettings]);

  useEffect(() => {
    safeStorageSet('haveitall_orders', orders);
  }, [orders]);

  useEffect(() => {
    safeStorageSet('haveitall_messages', messages);
  }, [messages]);

  useEffect(() => {
    safeStorageSet('haveitall_reviews', reviews);
  }, [reviews]);

  useEffect(() => {
    safeStorageSet('haveitall_cart', cart);
  }, [cart]);

  useEffect(() => {
    safeStorageSet('haveitall_wishlist', wishlist);
  }, [wishlist]);

  useEffect(() => {
    safeStorageSet('haveitall_vendors', vendors);
  }, [vendors]);

  useEffect(() => {
    if (currentVendor) {
      safeStorageSet('haveitall_current_vendor', currentVendor);
    } else {
      try {
        localStorage.removeItem('haveitall_current_vendor');
      } catch {}
    }
  }, [currentVendor]);

  useEffect(() => {
    safeStorageSet('haveitall_dropshippers', dropshippers);
  }, [dropshippers]);

  useEffect(() => {
    if (currentDropshipper) {
      safeStorageSet('haveitall_current_dropshipper', currentDropshipper);
    } else {
      try {
        localStorage.removeItem('haveitall_current_dropshipper');
      } catch {}
    }
  }, [currentDropshipper]);

  useEffect(() => {
    safeStorageSet('haveitall_dropship_cart', dropshipCart);
  }, [dropshipCart]);

  useEffect(() => {
    if (currentCustomer) {
      safeStorageSet('haveitall_current_customer', currentCustomer);
    } else {
      try {
        localStorage.removeItem('haveitall_current_customer');
      } catch {}
    }
  }, [currentCustomer]);

  // Toast helper
  const showToast = (message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast(null);
    }, 3500);
  };

  // Currency Formatter
  const formatPrice = (amount) => {
    const num = Number(amount) || 0;
    return `LKR ${num.toLocaleString('en-US')}`;
  };

  // Cart operations
  const addToCart = (product, size, color, quantity = 1) => {
    const chosenSize = size || (product.sizes && product.sizes[0]) || 'Standard';
    const chosenColor = color || (product.colors && product.colors[0]) || 'Default';

    setCart(prev => {
      const index = prev.findIndex(item =>
        item.product.id === product.id &&
        item.size === chosenSize &&
        item.color === chosenColor
      );

      if (index > -1) {
        const next = [...prev];
        next[index].quantity += quantity;
        return next;
      } else {
        return [...prev, { product, size: chosenSize, color: chosenColor, quantity }];
      }
    });

    showToast(`Added "${product.name}" to your cart!`);

    // On desktop: show cart in dedicated new page (/cart) not side drawer
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      setIsCartOpen(false);
      navigate('/cart');
    } else {
      setIsCartOpen(true);
    }
  };

  const updateCartQuantity = (index, newQuantity) => {
    if (newQuantity <= 0) {
      removeFromCart(index);
      return;
    }
    setCart(prev => {
      const next = [...prev];
      next[index].quantity = newQuantity;
      return next;
    });
  };

  const removeFromCart = (index) => {
    setCart(prev => {
      const item = prev[index];
      if (item) {
        showToast(`Removed "${item.product.name}" from cart`, 'info');
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  useEffect(() => {
    safeStorageSet('haveitall_applied_coupon', appliedCoupon);
  }, [appliedCoupon]);

  const clearCart = () => {
    setCart([]);
    setAppliedCoupon(null);
  };

  const cartSubtotal = cart.reduce((acc, item) => acc + (item.product.price * item.quantity), 0);
  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  const couponEvaluation = appliedCoupon ? evaluateCouponForCart(appliedCoupon, cart) : { valid: false, discountAmount: 0 };
  const couponDiscountAmount = couponEvaluation.valid ? couponEvaluation.discountAmount : 0;

  const applyCouponCode = async (rawCode) => {
    const code = normalizeCouponCode(rawCode);
    if (!code) {
      return { success: false, error: 'Please enter a coupon code.' };
    }
    const items = cart.map((item) => ({
      productId: item.product?.id || item.product?._id,
      name: item.product?.name,
      category: item.product?.category,
      subCategories: item.product?.subCategories || [],
      brand: item.product?.brand || '',
      price: Number(item.product?.price) || 0,
      quantity: Number(item.quantity) || 1
    }));

    try {
      const res = await api.validateCoupon(code, items);
      if (res?.success && res?.coupon) {
        setAppliedCoupon(res.coupon);
        showToast(`Coupon "${res.coupon.code}" applied (-${formatPrice(res.discountAmount)})!`, 'success');
        return { success: true, coupon: res.coupon, discountAmount: res.discountAmount };
      }
      return { success: false, error: res?.error || 'Invalid coupon code.' };
    } catch (err) {
      return { success: false, error: err?.message || 'Invalid coupon code.' };
    }
  };

  const removeAppliedCoupon = () => {
    setAppliedCoupon(null);
    showToast('Coupon removed', 'info');
  };

  const refreshCoupons = useCallback(async () => {
    try {
      const res = await api.getCoupons();
      if (Array.isArray(res)) {
        setCoupons(res);
      }
    } catch (err) {
      console.warn('Could not refresh coupons:', err?.message || err);
    }
  }, []);

  const addCoupon = async (couponData) => {
    try {
      const created = await api.createCoupon(couponData);
      setCoupons(prev => [created, ...prev.filter(c => c.id !== created.id)]);
      showToast(`Coupon "${created.code}" created and saved!`, 'success');
      return { success: true, coupon: created };
    } catch (err) {
      const msg = err?.message || 'Failed to create coupon';
      showToast(msg, 'error');
      return { success: false, error: msg };
    }
  };

  const updateCoupon = async (id, updates) => {
    try {
      const updated = await api.updateCoupon(id, updates);
      setCoupons(prev => prev.map(c => (c.id === id || c._id === id ? updated : c)));
      showToast(`Coupon "${updated.code}" updated!`, 'success');
      return { success: true, coupon: updated };
    } catch (err) {
      const msg = err?.message || 'Failed to update coupon';
      showToast(msg, 'error');
      return { success: false, error: msg };
    }
  };

  const deleteCoupon = async (id) => {
    try {
      await api.deleteCoupon(id);
      setCoupons(prev => prev.filter(c => c.id !== id && c._id !== id));
      showToast('Coupon deleted', 'info');
      return { success: true };
    } catch (err) {
      const msg = err?.message || 'Failed to delete coupon';
      showToast(msg, 'error');
      return { success: false, error: msg };
    }
  };

  // Wishlist operations (deprecated - no-ops for backward compatibility)
  const toggleWishlist = () => {};
  const isInWishlist = () => false;

  // Order creation with Sequential Waybill Number (+1 auto-increment)
  const createOrder = async (orderData) => {
    // Current waybill number from courier sticker sequence (e.g. 18666233)
    const assignedWaybill = String(waybillSettings.currentNumber || 18666233);

    // Auto increment by +1 for the next order
    if (waybillSettings.autoIncrement !== false) {
      const nextNum = (Number(waybillSettings.currentNumber) || 18666233) + 1;
      setWaybillSettings(prev => ({
        ...prev,
        currentNumber: nextNum
      }));
    }

    const newOrderPayload = {
      id: `ORD-${Date.now().toString().slice(-6)}`,
      waybillNumber: assignedWaybill,
      trackingNumber: assignedWaybill,
      courierPartner: 'Fardar Express Domestic (FED)',
      date: new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString(),
      status: orderData.paymentMethod === 'Bank Transfer' ? 'Payment Review' : 'Processing',
      customerId: orderData.customerId || currentCustomer?.id || null,
      customerEmail: orderData.email || currentCustomer?.email || '',
      ...orderData
    };

    try {
      const saved = await api.createOrder(newOrderPayload);
      const finalOrder = (saved && (saved.id || saved._id)) ? { ...newOrderPayload, ...saved } : newOrderPayload;
      setOrders(prev => [finalOrder, ...prev.filter(o => o.id !== finalOrder.id)]);
      if (finalOrder.waybillNumber && /^\d+$/.test(String(finalOrder.waybillNumber))) {
        setWaybillSettings(prev => ({
          ...prev,
          currentNumber: Number(finalOrder.waybillNumber) + 1
        }));
      }
      clearCart();
      // Auto-sync delivery address & phone fields onto logged-in customer profile state
      if (currentCustomer?.id) {
        const syncedAddress = String(orderData.rawAddress || orderData.address || currentCustomer.address || '').trim();
        const syncedDistrict = String(orderData.district || orderData.city || currentCustomer.district || '').trim();
        const syncedPhone1 = String(orderData.telephone1 || orderData.phone || currentCustomer.phone1 || '').trim();
        const syncedPhone2 = String(orderData.telephone2 || orderData.phone2 || currentCustomer.phone2 || '').trim();
        setCurrentCustomer(prev => prev ? {
          ...prev,
          address: syncedAddress || prev.address,
          district: syncedDistrict || prev.district,
          city: syncedDistrict || prev.city,
          phone1: syncedPhone1 || prev.phone1,
          telephone1: syncedPhone1 || prev.telephone1,
          phone2: syncedPhone2 || prev.phone2,
          telephone2: syncedPhone2 || prev.telephone2
        } : prev);
      }
      showToast(`Order #${finalOrder.id} confirmed and saved to MongoDB Atlas!`, 'success');
      return finalOrder;
    } catch (err) {
      console.error('Atlas order creation error:', err.message);
      showToast(`Failed to place order: ${err.message || 'Server error'}`, 'error');
      throw err;
    }
  };

  // Waybill barcode sticker sequence controls
  const updateWaybillSettings = async (newSettings) => {
    const updated = {
      ...waybillSettings,
      ...newSettings,
      startNumber: Number(newSettings.startNumber ?? waybillSettings.startNumber),
      endNumber: Number(newSettings.endNumber ?? waybillSettings.endNumber),
      currentNumber: Number(newSettings.currentNumber ?? waybillSettings.currentNumber),
      autoIncrement: newSettings.autoIncrement ?? waybillSettings.autoIncrement
    };
    setWaybillSettings(updated);
    safeStorageSet('haveitall_waybill_settings', updated);
    try {
      await api.updateSettings({ waybillSettings: updated });
      showToast('Waybill sticker sequence saved to MongoDB Atlas!', 'success');
    } catch (err) {
      showToast(`Waybill saved locally, DB sync failed: ${err.message}`, 'error');
    }
  };

  const incrementWaybillNumber = async (step = 1) => {
    const nextNum = (Number(waybillSettings.currentNumber) || 18666233) + step;
    const updated = { ...waybillSettings, currentNumber: nextNum };
    setWaybillSettings(updated);
    safeStorageSet('haveitall_waybill_settings', updated);
    try {
      await api.updateSettings({ waybillSettings: updated });
      showToast(`Waybill counter incremented by +${step} in MongoDB Atlas!`, 'success');
    } catch (err) {
      showToast(`Counter incremented locally, DB sync failed: ${err.message}`, 'error');
    }
  };

  const assignWaybillToOrder = async (orderId, newWaybill) => {
    const cleanNum = String(newWaybill).trim();
    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, waybillNumber: cleanNum, trackingNumber: cleanNum } : o));
    try {
      await api.updateOrder(orderId, { waybillNumber: cleanNum, trackingNumber: cleanNum });
      showToast(`Assigned Waybill #${cleanNum} to Order ${orderId} in MongoDB Atlas!`, 'success');
    } catch (err) {
      showToast(`Failed to assign waybill in database: ${err.message}`, 'error');
    }
  };

  const syncUnassignedOrdersWithWaybills = async () => {
    let nextNum = Number(waybillSettings.currentNumber) || 18666233;
    const updates = [];
    setOrders(prev => prev.map(o => {
      const isPureNumeric = o.waybillNumber && /^\d{7,8}$/.test(o.waybillNumber);
      if (!isPureNumeric) {
        const assigned = String(nextNum++);
        updates.push({ id: o.id, waybillNumber: assigned });
        return { ...o, waybillNumber: assigned, trackingNumber: assigned };
      }
      return o;
    }));
    const updatedSettings = { ...waybillSettings, currentNumber: nextNum };
    setWaybillSettings(updatedSettings);
    safeStorageSet('haveitall_waybill_settings', updatedSettings);
    try {
      await Promise.all([
        ...updates.map(u => api.updateOrder(u.id, { waybillNumber: u.waybillNumber, trackingNumber: u.waybillNumber })),
        api.updateSettings({ waybillSettings: updatedSettings })
      ]);
      showToast(`Assigned sequential waybill numbers to ${updates.length} orders in MongoDB Atlas!`, 'success');
    } catch (err) {
      showToast(`Some waybill updates failed to sync with database: ${err.message}`, 'error');
    }
  };

  const updateOrderStatus = async (orderId, newStatus) => {
    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o));
    try {
      await api.updateOrderStatus(orderId, newStatus);
      showToast(`Order #${orderId} updated to "${newStatus}" in MongoDB Atlas!`, 'success');
    } catch (err) {
      console.warn('Atlas order status sync:', err.message);
      showToast(`Database update failed: ${err.message}`, 'error');
    }
  };

  const updateOrder = async (orderId, updatedFields) => {
    try {
      setOrders(prev => prev.map(o => (o.id === orderId || o._id === orderId) ? { ...o, ...updatedFields } : o));
      const res = await api.updateOrder(orderId, updatedFields);
      showToast(`Order #${orderId} updated successfully!`, 'success');
      return { success: true, order: res };
    } catch (err) {
      console.error('Update order error:', err);
      showToast(`Failed to update order: ${err.message}`, 'error');
      return { success: false, error: err.message };
    }
  };

  const arrangePartialDelivery = async (orderId, payload) => {
    try {
      const res = await api.arrangePartialDelivery(orderId, payload);
      if (res?.order) {
        setOrders(prev => prev.map(o => (o.id === orderId || o._id === orderId) ? res.order : o));
        showToast(
          res.order.status === 'Partially Shipped'
            ? `Delivery arranged (${res.shipment?.waybillNumber}). Remaining out-of-stock item(s) marked Pending Restock!`
            : `Delivery arranged for all selected items (${res.shipment?.waybillNumber})!`,
          'success'
        );
        return { success: true, order: res.order, shipment: res.shipment };
      }
      return { success: false, error: res?.error || 'Could not arrange delivery' };
    } catch (err) {
      showToast(err?.message || 'Failed to arrange delivery', 'error');
      return { success: false, error: err?.message || 'Failed to arrange delivery' };
    }
  };

  const deleteOrder = async (orderId) => {
    try {
      setOrders(prev => prev.filter(o => o.id !== orderId && o._id !== orderId));
      await api.deleteOrder(orderId);
      showToast(`Order #${orderId} permanently deleted!`, 'info');
      return { success: true };
    } catch (err) {
      console.error('Delete order error:', err);
      showToast(`Failed to delete order: ${err.message}`, 'error');
      api.getOrders().then(data => { if (data) setOrders(data); }).catch(() => {});
      return { success: false, error: err.message };
    }
  };

  const refreshOrders = useCallback(async () => {
    try {
      const data = await api.getOrders();
      if (Array.isArray(data)) {
        const sorted = [...data].sort((a, b) => {
          const dateA = new Date(a.createdAt || a.date || 0).getTime();
          const dateB = new Date(b.createdAt || b.date || 0).getTime();
          return dateB - dateA;
        });
        setOrders(sorted);
        safeStorageSet('haveitall_orders', sorted);
        return sorted;
      }
    } catch (err) {
      console.warn('Failed to refresh orders:', err);
    }
    return null;
  }, []);

  const refreshMyOrders = useCallback(async () => {
    try {
      const data = await api.getMyOrders();
      if (Array.isArray(data)) {
        setOrders(data);
        return data;
      }
    } catch (err) {
      console.warn('Failed to refresh customer orders:', err);
    }
    return null;
  }, []);

  const refreshMyDropshipOrders = useCallback(async () => {
    try {
      const data = await api.getMyDropshipOrders();
      if (Array.isArray(data)) {
        setOrders(data);
        return data;
      }
    } catch (err) {
      console.warn('Failed to refresh dropship orders:', err);
    }
    return null;
  }, []);

  const requestFardarPickup = async (orderId, parcelWeight = '1', parcelDescription = '', options = {}) => {
    try {
      const res = await api.createFardarPickup(orderId, parcelWeight, parcelDescription, options);
      if (res && res.success) {
        const waybill = res.waybillNumber;
        setOrders(prev => prev.map(o => o.id === orderId ? {
          ...o,
          ...(res.order || {}),
          waybillNumber: waybill,
          trackingNumber: waybill,
          courierPartner: 'Fardar Express Domestic (FED)',
          fardarStatus: 'Pickup Requested',
          fardarResponse: res.order?.fardarResponse || res.raw
        } : o));
        showToast(`✅ Fardar Express Pickup Requested! Waybill: ${waybill}`, 'success');
        return { success: true, waybillNumber: waybill, order: res.order };
      }
      throw new Error(res?.error || 'Failed to create Fardar pickup');
    } catch (err) {
      showToast(`❌ Fardar API Error: ${err.message}`, 'error');
      return { success: false, error: err.message };
    }
  };

  const requestFardarExistingPickup = async (orderId, waybillId, parcelWeight = '1', parcelDescription = '') => {
    try {
      const res = await api.createFardarExistingPickup(orderId, waybillId, parcelWeight, parcelDescription);
      if (res && res.success) {
        const waybill = res.waybillNumber;
        setOrders(prev => prev.map(o => o.id === orderId ? {
          ...o,
          waybillNumber: waybill,
          trackingNumber: waybill,
          courierPartner: 'Fardar Express Domestic (FED)',
          fardarStatus: 'Pickup Requested (Existing Waybill)',
          fardarResponse: res.order?.fardarResponse || res.raw
        } : o));
        showToast(`✅ Existing Waybill Registered with Fardar! Waybill: ${waybill}`, 'success');
        return { success: true, waybillNumber: waybill, order: res.order };
      }
      throw new Error(res?.error || 'Failed to register existing waybill');
    } catch (err) {
      showToast(`❌ Fardar Existing API Error: ${err.message}`, 'error');
      return { success: false, error: err.message };
    }
  };

  const requestBatchFardarPickup = async (orderIds) => {
    try {
      const res = await api.createBatchFardarPickup(orderIds);
      if (res && res.success) {
        const updatedOrders = await api.getOrders().catch(() => null);
        if (updatedOrders) setOrders(updatedOrders);
        showToast(`✅ Dispatched ${res.successful} orders to Fardar Express!`, 'success');
        return res;
      }
      throw new Error(res?.error || 'Failed to batch dispatch');
    } catch (err) {
      showToast(`❌ Fardar Batch Error: ${err.message}`, 'error');
      return { success: false, error: err.message };
    }
  };

  // Multi-Vendor Authentication & Management
  const vendorLogin = async (email, password) => {
    try {
      const res = await api.loginVendor(email, password);
      if (res && res.success && res.vendor) {
        if (res.token) {
          localStorage.setItem('vendor_token', res.token);
          localStorage.setItem('auth_token', res.token);
        }
        setCurrentVendor(res.vendor);
        showToast(`Welcome back, ${res.vendor.name}!`, 'success');
        return { success: true, vendor: res.vendor };
      }
      return { success: false, error: res?.error || 'Invalid credentials' };
    } catch (err) {
      const msg = err.message || 'Invalid vendor email or password';
      const isPending = msg.toLowerCase().includes('pending');
      showToast(msg, isPending ? 'info' : 'error');
      return { success: false, pending: isPending, error: msg };
    }
  };

  const vendorRegister = async (vendorData) => {
    try {
      const res = await api.createVendor(vendorData);
      showToast(`Application submitted! Awaiting store admin approval.`, 'info');
      return { success: true, pending: true, vendor: res };
    } catch (err) {
      showToast(err.message || 'Registration failed', 'error');
      return { success: false, error: err.message };
    }
  };

  const vendorLogout = () => {
    setCurrentVendor(null);
    try {
      localStorage.removeItem('haveitall_current_vendor');
      localStorage.removeItem('vendor_token');
    } catch {}
    showToast('Logged out of Vendor Portal', 'info');
  };

  const updateVendor = async (id, updates) => {
    setVendors(prev => prev.map(v => v.id === id ? { ...v, ...updates } : v));
    if (currentVendor?.id === id) {
      setCurrentVendor(prev => ({ ...prev, ...updates }));
    }
    try {
      await api.updateVendor(id, updates);
      showToast('Vendor profile saved to MongoDB Atlas!', 'success');
    } catch (err) {
      console.warn('Atlas vendor update sync:', err.message);
      showToast(`Failed to update vendor in database: ${err.message}`, 'error');
    }
  };

  const approveVendor = async (id) => {
    setVendors(prev => prev.map(v => v.id === id ? { ...v, status: 'Active' } : v));
    if (currentVendor?.id === id) {
      setCurrentVendor(prev => ({ ...prev, status: 'Active' }));
    }
    try {
      await api.updateVendor(id, { status: 'Active' });
      showToast('Vendor approved and saved to MongoDB Atlas!', 'success');
    } catch (err) {
      console.warn('Atlas vendor approve sync:', err.message);
      showToast(`Failed to approve vendor in database: ${err.message}`, 'error');
    }
  };

  const rejectVendor = async (id) => {
    setVendors(prev => prev.map(v => v.id === id ? { ...v, status: 'Rejected' } : v));
    if (currentVendor?.id === id) {
      setCurrentVendor(null);
    }
    try {
      await api.updateVendor(id, { status: 'Rejected' });
      showToast('Vendor application rejected in MongoDB Atlas', 'warning');
    } catch (err) {
      console.warn('Atlas vendor reject sync:', err.message);
      showToast(`Failed to reject vendor in database: ${err.message}`, 'error');
    }
  };

  const suspendVendor = async (id, newStatus = null) => {
    const v = vendors.find(x => x.id === id);
    if (!v) return;
    const targetStatus = newStatus || (v.status === 'Suspended' ? 'Active' : 'Suspended');
    setVendors(prev => prev.map(x => x.id === id ? { ...x, status: targetStatus } : x));
    if (currentVendor?.id === id) {
      if (targetStatus === 'Suspended') {
        setCurrentVendor(null);
      } else {
        setCurrentVendor(prev => ({ ...prev, status: targetStatus }));
      }
    }
    try {
      await api.updateVendor(id, { status: targetStatus });
      showToast(targetStatus === 'Suspended' ? 'Vendor account suspended in MongoDB Atlas' : 'Vendor account reactivated in MongoDB Atlas', 'warning');
    } catch (err) {
      console.warn('Atlas vendor status sync:', err.message);
      showToast(`Failed to update vendor status in database: ${err.message}`, 'error');
    }
  };

  const deleteVendor = async (id) => {
    const v = vendors.find(x => x.id === id);
    const vendorName = v?.name || 'Vendor';
    setVendors(prev => prev.filter(x => x.id !== id));
    if (currentVendor?.id === id) {
      setCurrentVendor(null);
    }
    try {
      await api.deleteVendor(id);
      showToast(`Vendor "${vendorName}" permanently deleted`, 'success');
    } catch (err) {
      console.warn('Atlas vendor delete sync:', err.message);
      showToast(`Vendor "${vendorName}" removed locally`, 'info');
    }
  };

  // Dropshipper Authentication & Management
  const dropshipperLogin = async (email, password) => {
    try {
      const res = await api.loginDropshipper(email, password);
      if (res && res.success && res.dropshipper) {
        if (res.token) {
          localStorage.setItem('dropshipper_token', res.token);
          localStorage.setItem('auth_token', res.token);
        }
        setCurrentDropshipper(res.dropshipper);
        const myOrders = await api.getMyDropshipOrders().catch(() => null);
        if (Array.isArray(myOrders)) {
          setOrders(myOrders);
        }
        showToast(`Welcome back, ${res.dropshipper.name}!`, 'success');
        return { success: true, dropshipper: res.dropshipper };
      }
      return { success: false, error: res?.error || 'Invalid credentials' };
    } catch (err) {
      const msg = err.message || 'Invalid dropshipper email or password';
      const isPending = msg.toLowerCase().includes('pending');
      showToast(msg, isPending ? 'info' : 'error');
      return { success: false, pending: isPending, error: msg };
    }
  };

  const dropshipperRegister = async (data) => {
    try {
      const res = await api.createDropshipper(data);
      showToast(`Application submitted! Awaiting store admin approval.`, 'info');
      return { success: true, pending: true, dropshipper: res };
    } catch (err) {
      showToast(err.message || 'Registration failed', 'error');
      return { success: false, error: err.message };
    }
  };

  const dropshipperLogout = () => {
    setCurrentDropshipper(null);
    try {
      localStorage.removeItem('haveitall_current_dropshipper');
      localStorage.removeItem('dropshipper_token');
    } catch {}
    showToast('Logged out of Dropshipper Portal', 'info');
  };

  const updateDropshipper = async (id, updates) => {
    setDropshippers(prev => prev.map(d => d.id === id ? { ...d, ...updates } : d));
    if (currentDropshipper?.id === id) {
      setCurrentDropshipper(prev => ({ ...prev, ...updates }));
    }
    try {
      await api.updateDropshipper(id, updates);
      showToast('Dropshipper profile saved to MongoDB Atlas!', 'success');
    } catch (err) {
      console.warn('Atlas dropshipper update sync:', err.message);
      showToast(`Failed to update dropshipper in database: ${err.message}`, 'error');
    }
  };

  const approveDropshipper = async (id) => {
    setDropshippers(prev => prev.map(d => d.id === id ? { ...d, status: 'Active' } : d));
    if (currentDropshipper?.id === id) {
      setCurrentDropshipper(prev => ({ ...prev, status: 'Active' }));
    }
    try {
      await api.updateDropshipper(id, { status: 'Active' });
      showToast('Dropshipper approved and saved to MongoDB Atlas!', 'success');
    } catch (err) {
      console.warn('Atlas dropshipper approve sync:', err.message);
      showToast(`Failed to approve dropshipper in database: ${err.message}`, 'error');
    }
  };

  const rejectDropshipper = async (id) => {
    setDropshippers(prev => prev.map(d => d.id === id ? { ...d, status: 'Rejected' } : d));
    if (currentDropshipper?.id === id) {
      setCurrentDropshipper(null);
    }
    try {
      await api.updateDropshipper(id, { status: 'Rejected' });
      showToast('Dropshipper application rejected in MongoDB Atlas', 'warning');
    } catch (err) {
      console.warn('Atlas dropshipper reject sync:', err.message);
      showToast(`Failed to reject dropshipper in database: ${err.message}`, 'error');
    }
  };

  const suspendDropshipper = async (id, newStatus = null) => {
    const d = dropshippers.find(x => x.id === id);
    if (!d) return;
    const targetStatus = newStatus || (d.status === 'Suspended' ? 'Active' : 'Suspended');
    setDropshippers(prev => prev.map(x => x.id === id ? { ...x, status: targetStatus } : x));
    if (currentDropshipper?.id === id) {
      if (targetStatus === 'Suspended') {
        setCurrentDropshipper(null);
      } else {
        setCurrentDropshipper(prev => ({ ...prev, status: targetStatus }));
      }
    }
    try {
      await api.updateDropshipper(id, { status: targetStatus });
      showToast(targetStatus === 'Suspended' ? 'Dropshipper account suspended in MongoDB Atlas' : 'Dropshipper account reactivated in MongoDB Atlas', 'warning');
    } catch (err) {
      console.warn('Atlas dropshipper status sync:', err.message);
      showToast(`Failed to update dropshipper status in database: ${err.message}`, 'error');
    }
  };

  const deleteDropshipper = async (id) => {
    const d = dropshippers.find(x => x.id === id);
    const dropName = d?.name || 'Dropshipper';
    setDropshippers(prev => prev.filter(x => x.id !== id));
    if (currentDropshipper?.id === id) {
      setCurrentDropshipper(null);
    }
    try {
      await api.deleteDropshipper(id);
      showToast(`Dropshipper "${dropName}" permanently deleted`, 'success');
    } catch (err) {
      console.warn('Atlas dropshipper delete sync:', err.message);
      showToast(`Dropshipper "${dropName}" removed locally`, 'info');
    }
  };

  // Customer Shopper Authentication & Profile
  const customerLogin = async (email, password) => {
    try {
      const res = await api.loginCustomer(email, password);
      if (res && res.success && res.customer) {
        if (res.token) {
          localStorage.setItem('customer_token', res.token);
          localStorage.setItem('auth_token', res.token);
        }
        setCurrentCustomer(res.customer);
        const myOrders = await api.getMyOrders().catch(() => null);
        if (Array.isArray(myOrders)) {
          setOrders(myOrders);
        }
        showToast(`Welcome back, ${res.customer.name}!`, 'success');
        return { success: true, customer: res.customer };
      }
      throw new Error(res?.error || 'Invalid credentials');
    } catch (err) {
      showToast(err.message || 'Login failed', 'error');
      return { success: false, error: err.message };
    }
  };

  const customerGoogleLogin = async (credential, pendingDeliveryProfile = null) => {
    try {
      const res = await api.googleLoginCustomer(credential);
      if (res && res.success && res.customer) {
        if (res.token) {
          localStorage.setItem('customer_token', res.token);
          localStorage.setItem('auth_token', res.token);
        }
        let activeCustomer = res.customer;
        if (pendingDeliveryProfile && activeCustomer?.id) {
          const syncPayload = {
            ...(pendingDeliveryProfile.address ? { address: pendingDeliveryProfile.address } : {}),
            ...(pendingDeliveryProfile.district ? { district: pendingDeliveryProfile.district, city: pendingDeliveryProfile.district } : {}),
            ...(pendingDeliveryProfile.phone1 ? { phone1: pendingDeliveryProfile.phone1, telephone1: pendingDeliveryProfile.phone1 } : {}),
            ...(pendingDeliveryProfile.phone2 ? { phone2: pendingDeliveryProfile.phone2, telephone2: pendingDeliveryProfile.phone2 } : {})
          };
          if (Object.keys(syncPayload).length > 0) {
            const updatedRes = await api.updateCustomer(activeCustomer.id, syncPayload).catch(() => null);
            if (updatedRes?.customer) {
              activeCustomer = updatedRes.customer;
            } else {
              activeCustomer = { ...activeCustomer, ...syncPayload };
            }
          }
        }
        setCurrentCustomer(activeCustomer);
        const myOrders = await api.getMyOrders().catch(() => null);
        if (Array.isArray(myOrders)) {
          setOrders(myOrders);
        }
        showToast(`Welcome, ${activeCustomer.name}!`, 'success');
        return { success: true, customer: activeCustomer };
      }
      throw new Error(res?.error || 'Google sign-in failed');
    } catch (err) {
      showToast(err.message || 'Google sign-in failed', 'error');
      return { success: false, error: err.message };
    }
  };

  const customerRegister = async (data) => {
    try {
      const res = await api.registerCustomer(data);
      if (res && res.success && res.customer) {
        if (res.token) {
          localStorage.setItem('customer_token', res.token);
          localStorage.setItem('auth_token', res.token);
        }
        setCurrentCustomer(res.customer);
        showToast(`Welcome to HAVEITALL, ${res.customer.name}! Account created successfully.`, 'success');
        return { success: true, customer: res.customer };
      }
      throw new Error(res?.error || 'Registration failed');
    } catch (err) {
      showToast(err.message || 'Registration failed', 'error');
      return { success: false, error: err.message };
    }
  };

  const customerLogout = () => {
    setCurrentCustomer(null);
    try {
      localStorage.removeItem('haveitall_current_customer');
      localStorage.removeItem('customer_token');
      localStorage.removeItem('auth_token');
    } catch {}
    showToast('You have been signed out', 'info');
  };

  const updateCustomerProfile = async (updates) => {
    if (!currentCustomer?.id) {
      showToast('Please log in to update your profile', 'error');
      return { success: false, error: 'Not logged in' };
    }
    const updated = { ...currentCustomer, ...updates };
    setCurrentCustomer(updated);
    try {
      await api.updateCustomer(currentCustomer.id, updates);
      showToast('Profile details updated successfully!', 'success');
      return { success: true, customer: updated };
    } catch (err) {
      console.warn('Atlas customer update sync:', err.message);
      showToast('Profile updated locally', 'info');
      return { success: true, customer: updated };
    }
  };

  // Dropshipper Cart Management (Multi-Product Orders for One Customer)
  const addToDropshipCart = (product, options = {}) => {
    if (!product) return;
    const discountPercent = currentDropshipper?.discountPercentage || 20;
    const wholesalePrice = Math.round(Number(product.price) * (1 - discountPercent / 100));
    const size = options.size || (product.sizes && product.sizes[0]) || 'Standard';
    const color = options.color || (product.colors && product.colors[0]) || 'Default';
    const quantity = Math.max(1, Number(options.quantity) || 1);
    const sellingPrice = options.sellingPrice !== undefined ? Math.max(0, Number(options.sellingPrice)) : Number(product.price);
    const cartItemId = options.cartItemId || `${product.id}-${size}-${color}`;

    setDropshipCart(prev => {
      const existingIndex = prev.findIndex(item => item.cartItemId === cartItemId);
      if (existingIndex > -1) {
        const updated = [...prev];
        const existing = updated[existingIndex];
        const newQty = existing.quantity + quantity;
        updated[existingIndex] = {
          ...existing,
          quantity: newQty,
          sellingPrice: options.sellingPrice !== undefined ? Number(options.sellingPrice) : existing.sellingPrice
        };
        showToast(`Updated "${product.name}" in Dropship Cart (x${newQty})`, 'success');
        return updated;
      }

      const newItem = {
        cartItemId,
        id: product.id,
        name: product.name,
        image: product.image || (product.images && product.images[0]) || '',
        category: product.category || 'Cosmetics',
        size,
        color,
        sizes: product.sizes || ['Standard'],
        colors: product.colors || ['Default'],
        retailPrice: Number(product.price),
        wholesalePrice,
        sellingPrice,
        quantity,
        stockQty: product.stockQty || 10
      };
      showToast(`Added "${product.name}" to Dropship Cart`, 'success');
      return [...prev, newItem];
    });
  };

  const updateDropshipCartItem = (cartItemId, updates) => {
    setDropshipCart(prev => prev.map(item => {
      if (item.cartItemId === cartItemId) {
        return { ...item, ...updates };
      }
      return item;
    }));
  };

  const removeFromDropshipCart = (cartItemId) => {
    setDropshipCart(prev => {
      const item = prev.find(i => i.cartItemId === cartItemId);
      if (item) {
        showToast(`Removed "${item.name}" from Dropship Cart`, 'info');
      }
      return prev.filter(i => i.cartItemId !== cartItemId);
    });
  };

  const clearDropshipCart = () => {
    setDropshipCart([]);
    try {
      localStorage.removeItem('haveitall_dropship_cart');
    } catch {}
  };

  // Create Dropship Order (Direct customer fulfillment with server-assigned sequential Waybill)
  const createDropshipOrder = async (dropshipData) => {
    const assignedWaybill = String(waybillSettings.currentNumber || 18666233);
    const profit = Math.max(0, (Number(dropshipData.sellingTotal) || 0) - (Number(dropshipData.wholesaleTotal) || 0));

    const newOrderPayload = {
      id: `DROP-${Date.now().toString().slice(-6)}`,
      waybillNumber: assignedWaybill,
      trackingNumber: assignedWaybill,
      courierPartner: 'Fardar Express Domestic (FED)',
      date: new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString(),
      status: 'Processing',
      customer: dropshipData.customerName,
      phone: dropshipData.customerPhone,
      altPhone: dropshipData.customerAltPhone || dropshipData.altPhone || '',
      city: dropshipData.customerCity || dropshipData.city || '',
      address: dropshipData.customerAddress,
      total: Number(dropshipData.sellingTotal) || Number(dropshipData.wholesaleTotal),
      paymentMethod: dropshipData.paymentMethod || 'Cash on Delivery',
      notes: dropshipData.notes || `Dropshipped by ${currentDropshipper?.storeName || 'Reseller'}`,
      products: dropshipData.products || [],
      isDropship: true,
      dropshipperId: currentDropshipper?.id || 'drop-1',
      dropshipperEmail: currentDropshipper?.email || '',
      dropshipperName: currentDropshipper?.storeName || 'Reseller Partner',
      dropshipSenderPhone: currentDropshipper?.phone || '',
      wholesaleCost: dropshipData.wholesaleTotal,
      dropshipperProfit: profit
    };

    try {
      const saved = await api.createOrder(newOrderPayload);
      const finalOrder = (saved && (saved.id || saved._id)) ? { ...newOrderPayload, ...saved } : newOrderPayload;
      setOrders(prev => [finalOrder, ...prev.filter(o => o.id !== finalOrder.id)]);

      if (finalOrder.waybillNumber && /^\d+$/.test(String(finalOrder.waybillNumber))) {
        setWaybillSettings(prev => ({
          ...prev,
          currentNumber: Number(finalOrder.waybillNumber) + 1
        }));
      }

      // Update local dropshipper wallet/orders state (server already persisted the increment)
      if (currentDropshipper) {
        const updatedBalance = (currentDropshipper.walletBalance || 0) + profit;
        const updatedOrders = (currentDropshipper.totalOrders || 0) + 1;
        setDropshippers(prev => prev.map(d => d.id === currentDropshipper.id ? { ...d, walletBalance: updatedBalance, totalOrders: updatedOrders } : d));
        setCurrentDropshipper(prev => prev ? ({ ...prev, walletBalance: updatedBalance, totalOrders: updatedOrders }) : prev);
      }

      if (dropshipData.clearCart !== false) {
        clearDropshipCart();
      }

      showToast(`Dropship order placed! Waybill #${finalOrder.waybillNumber} saved to MongoDB Atlas!`);
      return finalOrder;
    } catch (err) {
      console.error('Atlas dropship order error:', err.message);
      showToast(`Failed to place dropship order: ${err.message || 'Server error'}`, 'error');
      throw err;
    }
  };

  // Product management for Admin
  const addProduct = async (newProd) => {
    const generatedId = newProd.id || (Date.now()).toString();
    const product = {
      ...newProd,
      id: generatedId,
      name: newProd.name || 'Untitled Creation',
      category: newProd.category || (categories[0]?.name || 'Skincare'),
      brand: newProd.brand || (brands[0]?.name || 'HAVEITALL'),
      price: Number(newProd.price || 0),
      oldPrice: newProd.oldPrice ? Number(newProd.oldPrice) : undefined,
      stockQty: Number(newProd.stockQty || 10),
      rating: newProd.rating ? Number(newProd.rating) : 5.0,
      reviews: newProd.reviews ? Number(newProd.reviews) : 1,
      inStock: newProd.inStock !== undefined ? Boolean(newProd.inStock) : true,
      barcode: newProd.barcode || `HAVEITALL-${Date.now().toString().slice(-6)}`
    };

    // Optimistically update React State
    setProducts(prev => [product, ...prev.filter(p => p.id !== product.id)]);

    try {
      const saved = await api.createProduct(product);
      if (saved && saved.id) {
        setProducts(prev => prev.map(p => p.id === product.id ? { ...p, ...saved } : p));
      }
      showToast(`Product "${product.name}" added and saved to MongoDB!`, 'success');
      return saved || product;
    } catch (err) {
      console.warn('Atlas product sync:', err.message);
      showToast(`Product "${product.name}": ${err.message || 'Failed to save to database'}`, 'error');
      return product;
    }
  };

  const updateProduct = async (id, updatedFields) => {
    setProducts(prev => prev.map(p => {
      if (p.id === id) {
        return {
          ...p,
          ...updatedFields,
          price: Number(updatedFields.price !== undefined ? updatedFields.price : p.price),
          oldPrice: updatedFields.oldPrice ? Number(updatedFields.oldPrice) : p.oldPrice,
          stockQty: Number(updatedFields.stockQty !== undefined ? updatedFields.stockQty : p.stockQty)
        };
      }
      return p;
    }));

    try {
      await api.updateProduct(id, updatedFields);
      showToast('Product updated in MongoDB successfully!', 'success');
    } catch (err) {
      console.warn('Atlas product update sync:', err.message);
      showToast(`Product updated locally: ${err.message || 'Database not reached'}`, 'warning');
    }
  };

  const deleteProduct = async (id) => {
    setProducts(prev => prev.filter(p => p.id !== id));
    try {
      await api.deleteProduct(id);
      showToast('Product deleted from MongoDB', 'info');
    } catch (err) {
      console.warn('Atlas product delete sync:', err.message);
      showToast(`Product deleted locally: ${err.message || 'Database not reached'}`, 'warning');
    }
  };

  const bulkAddProducts = async (newProductsList, replaceExisting = false) => {
    if (!Array.isArray(newProductsList) || newProductsList.length === 0) return 0;
    const formatted = newProductsList.map((p, index) => {
      const rawGallery = Array.isArray(p.images) && p.images.length > 0 ? p.images : (p.image ? [p.image] : []);
      const optGallery = rawGallery.map(img => optimizeProductImage(img, 1600, 92));
      const optMain = p.image ? optimizeProductImage(p.image, 1600, 92) : (optGallery[0] || '');

      return {
        ...p,
        id: p.id ? String(p.id) : (Date.now() + index).toString(),
        price: Number(p.price || 0),
        oldPrice: p.oldPrice ? Number(p.oldPrice) : undefined,
        stockQty: Number(p.stockQty !== undefined ? p.stockQty : 10),
        rating: Number(p.rating || 5.0),
        reviews: Number(p.reviews || 0),
        inStock: p.inStock !== undefined ? Boolean(p.inStock) : true,
        colors: Array.isArray(p.colors) ? p.colors : (p.colors ? String(p.colors).split(/[|,]/).map(s => s.trim()).filter(Boolean) : []),
        sizes: Array.isArray(p.sizes) ? p.sizes : (p.sizes ? String(p.sizes).split(/[|,]/).map(s => s.trim()).filter(Boolean) : []),
        images: optGallery,
        image: optMain,
        barcode: p.barcode || `HAVEITALL-${Date.now().toString().slice(-6)}`
      };
    });

    if (replaceExisting) {
      setProducts(formatted);
    } else {
      setProducts(prev => [...formatted, ...prev]);
    }

    try {
      await api.bulkCreateProducts(formatted, replaceExisting);
      showToast(`Successfully saved ${formatted.length} products to MongoDB Atlas!`, 'success');
    } catch (err) {
      console.warn('Atlas bulk products sync:', err.message);
      showToast(`Saved ${formatted.length} products locally: ${err.message || 'Database not reached'}`, 'warning');
    }

    return formatted.length;
  };

  // Brand management for Admin
  const addBrand = async (newBrand) => {
    const brand = {
      ...newBrand,
      id: newBrand?.id || `brand-${Date.now()}`
    };
    setBrands(prev => [brand, ...prev]);
    try {
      const saved = await api.createBrand(brand);
      if (saved && (saved.id || saved._id)) {
        setBrands(prev => prev.map(b => b.id === brand.id ? { ...b, ...saved } : b));
      }
      showToast(`Brand "${brand.name}" saved to MongoDB Atlas!`, 'success');
      return saved || brand;
    } catch (err) {
      console.warn('Atlas brand sync:', err.message);
      showToast(`Failed to save brand to database: ${err.message}`, 'error');
      return brand;
    }
  };

  const updateBrand = async (id, updatedFields) => {
    setBrands(prev => prev.map(b => b.id === id ? { ...b, ...updatedFields } : b));
    try {
      const saved = await api.updateBrand(id, updatedFields);
      if (saved && (saved.id || saved._id)) {
        setBrands(prev => prev.map(b => b.id === id ? { ...b, ...saved } : b));
      }
      showToast('Brand updated in MongoDB Atlas!', 'success');
    } catch (err) {
      console.warn('Atlas brand update sync:', err.message);
      showToast(`Failed to update brand in database: ${err.message}`, 'error');
    }
  };

  const deleteBrand = async (id) => {
    setBrands(prev => prev.filter(b => b.id !== id));
    try {
      await api.deleteBrand(id);
      showToast('Brand removed from MongoDB Atlas', 'info');
    } catch (err) {
      console.warn('Atlas brand delete sync:', err.message);
      showToast(`Failed to delete brand from database: ${err.message}`, 'error');
    }
  };

  const bulkAddBrands = async (newBrandsList, replaceExisting = false) => {
    if (!Array.isArray(newBrandsList) || newBrandsList.length === 0) {
      showToast('No valid brands found to import', 'error');
      return 0;
    }

    const formatted = newBrandsList.map((b, index) => {
      const defaultFaqs = [
        {
          q: `Are all ${b.name || 'brand'} products authentic and verified?`,
          a: `Yes, every creation under ${b.name || 'this brand'} is directly sourced from authorized brand distributors with verified batch codes and original seals.`
        },
        {
          q: `How do I store and use ${b.name || 'brand'} products?`,
          a: 'Store in a cool, dry place away from direct sunlight. Ensure lids and caps are tightly closed after every use.'
        },
        {
          q: 'What is the islandwide delivery timeline?',
          a: 'Orders arrive in 2-4 business days across Sri Lanka with live tracking. Colombo orders arrive within 24-48 hours.'
        }
      ];

      let parsedFaqs = [];
      if (Array.isArray(b.faqs) && b.faqs.length > 0) {
        parsedFaqs = b.faqs.map(f => ({
          q: f.q || f.question || '',
          a: f.a || f.answer || ''
        })).filter(f => f.q && f.a);
      } else if (typeof b.faqs === 'string' && b.faqs.trim()) {
        try {
          const parsed = JSON.parse(b.faqs);
          if (Array.isArray(parsed)) {
            parsedFaqs = parsed.map(f => ({
              q: f.q || f.question || '',
              a: f.a || f.answer || ''
            })).filter(f => f.q && f.a);
          }
        } catch {
          parsedFaqs = b.faqs.split(';').map(part => {
            const [q, a] = part.split('|').map(s => s.trim());
            return { q: q || '', a: a || '' };
          }).filter(f => f.q && f.a);
        }
      }

      return {
        id: b.id ? String(b.id) : `brand-${Date.now()}-${index}`,
        name: b.name || `Brand ${index + 1}`,
        logo: b.logo || '/images/placeholder-brand.webp',
        banner: b.banner || '/images/placeholder-banner.webp',
        description: b.description || 'Authentic global skincare and beauty partner.',
        origin: b.origin || 'Colombo, Sri Lanka',
        featured: Boolean(b.featured === true || b.featured === 'true'),
        faqs: parsedFaqs.length > 0 ? parsedFaqs : defaultFaqs
      };
    });

    if (replaceExisting) {
      setBrands(formatted);
    } else {
      setBrands(prev => [...formatted, ...prev]);
    }

    try {
      await api.bulkCreateBrands(formatted, replaceExisting);
      showToast(`Successfully synced ${formatted.length} brands with MongoDB Atlas!`, 'success');
    } catch (err) {
      console.warn('Atlas bulk brands sync:', err.message);
      showToast(`Failed to bulk sync brands to database: ${err.message}`, 'error');
    }
    return formatted.length;
  };

  // Banner / Scroll Image management for Admin
  const addBanner = async (newBanner) => {
    const cleanTitle = (newBanner.title && String(newBanner.title).trim())
      ? String(newBanner.title).trim()
      : 'Scroll Image';

    const banner = {
      link: newBanner?.link || '/shop',
      pages: Array.isArray(newBanner?.pages) && newBanner.pages.length > 0 ? newBanner.pages : ['Home'],
      ...newBanner,
      title: cleanTitle,
      id: newBanner?.id || `banner-${Date.now()}`,
      sortOrder: typeof newBanner?.sortOrder === 'number' ? newBanner.sortOrder : 0
    };
    if (!Array.isArray(banner.pages) || banner.pages.length === 0) {
      banner.pages = ['Home'];
    }
    setBanners(prev => [banner, ...prev]);
    try {
      const saved = await api.createBanner(banner);
      if (saved && (saved.id || saved._id)) {
        setBanners(prev => prev.map(b => b.id === banner.id ? { ...b, ...saved } : b));
      }
      showToast('Scroll image added & saved to MongoDB Atlas!', 'success');
    } catch (err) {
      console.warn('Atlas banner sync:', err.message);
      showToast(`Failed to save scroll image to database: ${err.message}`, 'error');
    }
    return banner;
  };

  const bulkAddBanners = async (newBannersList, replaceExisting = false) => {
    if (!Array.isArray(newBannersList) || newBannersList.length === 0) {
      showToast('No valid scroll images found to import', 'error');
      return 0;
    }

    const formatted = newBannersList.map((b, index) => ({
      id: b.id ? String(b.id) : `banner-${Date.now()}-${index}`,
      title: b.title || `Scroll Image #${index + 1}`,
      link: b.link || '/shop',
      pages: Array.isArray(b.pages) && b.pages.length > 0 ? b.pages : ['Home'],
      image: b.image || '/images/placeholder-banner.webp',
      sortOrder: typeof b.sortOrder === 'number' ? b.sortOrder : index
    }));

    if (replaceExisting) {
      setBanners(formatted);
    } else {
      setBanners(prev => [...prev, ...formatted]);
    }

    try {
      await api.bulkCreateBanners(formatted, replaceExisting);
      showToast(`Successfully saved ${formatted.length} scroll images to MongoDB Atlas!`, 'success');
    } catch (err) {
      console.warn('Atlas bulk banners sync:', err.message);
      showToast(`Failed to save scroll images to database: ${err.message}`, 'error');
    }
    return formatted.length;
  };

  const reorderBanners = async (orderedBanners) => {
    if (!Array.isArray(orderedBanners)) return;
    const withOrder = orderedBanners.map((b, idx) => ({ ...b, sortOrder: idx }));
    setBanners(withOrder);
    try {
      await api.reorderBanners(withOrder.map(b => b.id || b._id));
      showToast('Banner order saved to MongoDB Atlas!', 'success');
    } catch (err) {
      console.warn('Atlas banner reorder sync:', err.message);
      showToast(`Failed to save banner order to database: ${err.message}`, 'error');
    }
  };

  const updateBanner = async (id, updatedFields) => {
    const cleanFields = { ...updatedFields };
    if ('title' in cleanFields && (!cleanFields.title || !String(cleanFields.title).trim())) {
      cleanFields.title = 'Scroll Image';
    }
    setBanners(prev => prev.map(b => b.id === id ? { ...b, ...cleanFields } : b));
    try {
      await api.updateBanner(id, cleanFields);
      showToast('Scroll image updated in MongoDB Atlas!', 'success');
    } catch (err) {
      console.warn('Atlas banner update sync:', err.message);
      showToast(`Failed to update scroll image in database: ${err.message}`, 'error');
    }
  };

  const deleteBanner = async (id) => {
    setBanners(prev => prev.filter(b => b.id !== id));
    try {
      await api.deleteBanner(id);
      showToast('Scroll image removed from MongoDB Atlas', 'info');
    } catch (err) {
      console.warn('Atlas banner delete sync:', err.message);
      showToast(`Failed to delete scroll image from database: ${err.message}`, 'error');
    }
  };

  const updateSliderSettings = async (newSettings) => {
    const merged = { ...sliderSettings, ...newSettings };
    setSliderSettings(merged);
    try {
      await api.updateSettings({ sliderSettings: merged });
      showToast('Slider timing settings saved to MongoDB Atlas!', 'success');
    } catch (err) {
      console.warn('Atlas slider settings sync:', err.message);
      showToast(`Failed to save slider settings to database: ${err.message}`, 'error');
    }
  };

  // Category Management for Admin
  const addCategory = async (catData) => {
    const cat = {
      ...catData,
      id: catData.id || `cat-${Date.now()}`,
      count: Number(catData.count || 0)
    };
    setCategories(prev => [...prev, cat]);
    try {
      await api.createCategory(cat);
      showToast(`Category "${cat.name}" saved to MongoDB Atlas!`, 'success');
    } catch (err) {
      console.warn('Atlas category sync:', err.message);
      showToast(`Failed to save category to database: ${err.message}`, 'error');
    }
    return cat;
  };

  const updateCategory = async (id, catData) => {
    setCategories(prev => prev.map(c => c.id === id ? { ...c, ...catData } : c));
    try {
      await api.updateCategory(id, catData);
      showToast('Category updated in MongoDB Atlas!', 'success');
    } catch (err) {
      console.warn('Atlas category update sync:', err.message);
      showToast(`Failed to update category in database: ${err.message}`, 'error');
    }
  };

  const deleteCategory = async (id) => {
    setCategories(prev => prev.filter(c => c.id !== id));
    try {
      await api.deleteCategory(id);
      showToast('Category removed from MongoDB Atlas', 'info');
    } catch (err) {
      console.warn('Atlas category delete sync:', err.message);
      showToast(`Failed to delete category from database: ${err.message}`, 'error');
    }
  };

  const bulkAddCategories = async (newCategoriesList, replaceExisting = false) => {
    if (!Array.isArray(newCategoriesList) || newCategoriesList.length === 0) {
      showToast('No valid categories found to import', 'error');
      return 0;
    }

    const formatted = newCategoriesList.map((c, index) => ({
      id: c.id ? String(c.id) : `cat-${Date.now()}-${index}`,
      name: c.name || `Category ${index + 1}`,
      image: c.image || '/images/placeholder-category.webp',
      count: Number(c.count) >= 0 ? Number(c.count) : 10,
      description: c.description || 'Exclusive curated collection for discerning clients.'
    }));

    if (replaceExisting) {
      setCategories(formatted);
    } else {
      setCategories(prev => [...prev, ...formatted]);
    }

    try {
      await api.bulkCreateCategories(formatted, replaceExisting);
      showToast(`Successfully saved ${formatted.length} categories to MongoDB Atlas!`, 'success');
    } catch (err) {
      console.warn('Atlas bulk categories sync:', err.message);
      showToast(`Failed to save categories to database: ${err.message}`, 'error');
    }
    return formatted.length;
  };

  // Review & Comment Management
  const addReview = async (reviewData) => {
    const rev = {
      id: `rev-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      verifiedPurchase: true,
      author: reviewData.author || 'Store Customer',
      rating: Number(reviewData.rating || 5),
      comment: reviewData.comment || '',
      city: reviewData.city || 'Colombo',
      avatar: (reviewData.author || 'SC').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase(),
      productId: reviewData.productId || 'general'
    };

    setReviews(prev => [rev, ...prev]);

    try {
      await api.createReview(rev);
      showToast('Thank you! Your review has been saved to MongoDB Atlas.', 'success');
    } catch (err) {
      console.warn('Atlas review sync:', err.message);
      showToast('Review submitted locally', 'info');
    }
    return rev;
  };

  const updateSettings = async (newSettings) => {
    setSettings(prev => ({ ...prev, ...newSettings }));
    try {
      const saved = await api.updateSettings(newSettings);
      if (saved && typeof saved === 'object') {
        applyServerSettings(saved);
      }
      showToast('Store settings saved to MongoDB Atlas!', 'success');
      return { success: true };
    } catch (err) {
      console.warn('Atlas settings sync:', err.message);
      showToast(`Failed to save settings to database: ${err.message}`, 'error');
      return { success: false, error: err.message };
    }
  };

  // WhatsApp link generator
  const getWhatsAppProductLink = (product, size, color, quantity = 1) => {
    const cleanPhone = settings.whatsapp.replace(/\D/g, '');
    const chosenSize = size || (product.sizes && product.sizes[0]) || 'Standard';
    const chosenColor = color || (product.colors && product.colors[0]) || 'Default';
    const generic = new Set(['', 'standard', 'free size', 'one size', 'default', 'regular']);
    const variantLines = [
      !generic.has(String(chosenSize).trim().toLowerCase()) ? `*Size:* ${chosenSize}` : '',
      !generic.has(String(chosenColor).trim().toLowerCase()) ? `*Colour:* ${chosenColor}` : ''
    ].filter(Boolean).join('\n');
    const text = `Hello HAVEITALL! 👋\nI would like to order the following item:\n\n*Product:* ${product.name}\n*Price:* ${formatPrice(product.price)}\n${variantLines ? `${variantLines}\n` : ''}*Quantity:* ${quantity}\n\nPlease confirm availability and payment details. Thank you!`;
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
  };

  const getWhatsAppCartLink = (customerInfo = {}) => {
    const cleanPhone = settings.whatsapp.replace(/\D/g, '');
    let text = `Hello HAVEITALL! 👋\nI would like to place an order for the items in my cart:\n\n`;
    cart.forEach((item, idx) => {
      text += `${idx + 1}. *${item.product.name}* (Size: ${item.size}, Color: ${item.color}) x ${item.quantity} = ${formatPrice(item.product.price * item.quantity)}\n`;
    });
    text += `\n*Subtotal:* ${formatPrice(cartSubtotal)}\n`;
    if (customerInfo.name) {
      text += `\n*Customer Details:*\nName: ${customerInfo.name}\nPhone: ${customerInfo.phone || ''}\nAddress: ${customerInfo.address || ''}, ${customerInfo.city || ''}\n`;
    }
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
  };

  // Messages & Contact Inquiry
  const addMessage = async (msg) => {
    const newMsg = {
      id: `msg-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      read: false,
      ...msg
    };
    setMessages(prev => [newMsg, ...prev]);
    try {
      await api.createMessage(newMsg);
      showToast('Message sent & recorded in MongoDB Atlas! Our studio will reply shortly.', 'success');
    } catch (err) {
      console.warn('Atlas message sync:', err.message);
      showToast('Message sent! Our studio team will get back to you shortly.', 'info');
    }
    return newMsg;
  };

  const markMessageAsRead = async (id) => {
    setMessages(prev => prev.map(m => m.id === id ? { ...m, read: true } : m));
    try {
      await api.markMessageRead(id);
    } catch (err) {
      console.warn('Atlas message read sync:', err.message);
    }
  };

  const deleteMessage = async (id) => {
    setMessages(prev => prev.filter(m => m.id !== id));
    try {
      await api.deleteMessage(id);
      showToast('Message deleted from MongoDB Atlas', 'info');
    } catch (err) {
      console.warn('Atlas message delete sync:', err.message);
    }
  };

  return (
    <StoreContext.Provider
      value={{
        products,
        loading,
        productsLoading: loading,
        categories,
        brands,
        settings,
        banners,
        orders,
        messages,
        reviews,
        cart,
        wishlist,
        coupons,
        appliedCoupon,
        couponEvaluation,
        couponDiscountAmount,
        applyCouponCode,
        removeAppliedCoupon,
        refreshCoupons,
        addCoupon,
        updateCoupon,
        deleteCoupon,
        backendConnected,
        refreshStoreData,
        isSearchOpen,
        isCartOpen,
        toast,
        cartSubtotal,
        cartCount,
        setIsSearchOpen,
        setIsCartOpen,
        showToast,
        formatPrice,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        toggleWishlist,
        isInWishlist,
        createOrder,
        refreshOrders,
        refreshMyOrders,
        refreshMyDropshipOrders,
        updateOrderStatus,
        arrangePartialDelivery,
        updateOrder,
        deleteOrder,
        addProduct,
        updateProduct,
        deleteProduct,
        setProducts,
        bulkAddProducts,
        setSettings,
        updateSettings,
        setBanners,
        addBanner,
        updateBanner,
        deleteBanner,
        bulkAddBanners,
        reorderBanners,
        sliderSettings,
        setSliderSettings,
        updateSliderSettings,
        setCategories,
        addCategory,
        updateCategory,
        deleteCategory,
        bulkAddCategories,
        setBrands,
        addBrand,
        updateBrand,
        deleteBrand,
        bulkAddBrands,
        addMessage,
        markMessageAsRead,
        deleteMessage,
        addReview,
        setReviews,
        getWhatsAppProductLink,
        getWhatsAppCartLink,
        waybillSettings,
        setWaybillSettings,
        updateWaybillSettings,
        incrementWaybillNumber,
        assignWaybillToOrder,
        syncUnassignedOrdersWithWaybills,
        requestFardarPickup,
        requestFardarExistingPickup,
        requestBatchFardarPickup,
        vendors,
        setVendors,
        currentVendor,
        setCurrentVendor,
        vendorLogin,
        vendorRegister,
        vendorLogout,
        updateVendor,
        approveVendor,
        rejectVendor,
        suspendVendor,
        deleteVendor,
        dropshippers,
        setDropshippers,
        currentDropshipper,
        setCurrentDropshipper,
        dropshipperLogin,
        dropshipperRegister,
        dropshipperLogout,
        updateDropshipper,
        approveDropshipper,
        rejectDropshipper,
        suspendDropshipper,
        deleteDropshipper,
        createDropshipOrder,
        dropshipCart,
        addToDropshipCart,
        updateDropshipCartItem,
        removeFromDropshipCart,
        clearDropshipCart,
        currentCustomer,
        setCurrentCustomer,
        customerLogin,
        customerGoogleLogin,
        customerRegister,
        customerLogout,
        updateCustomerProfile
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};
