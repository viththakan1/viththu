const RAW_API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const API_BASE = `${RAW_API_URL}/api`;

const getAuthToken = (endpoint = '') => {
  try {
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '';

    // Route-aware token selection so Admin, Vendor, Dropshipper, and Customer tokens never collide
    if (endpoint.startsWith('/orders/my-dropship-orders')) {
      return localStorage.getItem('dropshipper_token') || localStorage.getItem('auth_token') || '';
    }
    if (endpoint.startsWith('/orders/my-orders')) {
      return localStorage.getItem('customer_token') || localStorage.getItem('auth_token') || '';
    }
    if (endpoint.startsWith('/admin') || pathname.startsWith('/admin')) {
      return localStorage.getItem('admin_token') || localStorage.getItem('auth_token') || '';
    }
    if (pathname.startsWith('/vendor')) {
      return localStorage.getItem('vendor_token') || localStorage.getItem('auth_token') || '';
    }
    if (pathname.startsWith('/dropshipper')) {
      return localStorage.getItem('dropshipper_token') || localStorage.getItem('auth_token') || '';
    }

    return (
      localStorage.getItem('customer_token') ||
      localStorage.getItem('admin_token') ||
      localStorage.getItem('vendor_token') ||
      localStorage.getItem('dropshipper_token') ||
      localStorage.getItem('auth_token') ||
      ''
    );
  } catch {
    return '';
  }
};

const request = async (endpoint, options = {}) => {
  const token = getAuthToken(endpoint);
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const config = {
    cache: 'no-store',
    ...options,
    headers,
  };

  try {
    const res = await fetch(`${API_BASE}${endpoint}`, config);
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || `HTTP error! status: ${res.status}`);
    }
    return await res.json();
  } catch (error) {
    console.warn(`[API] Error on ${options.method || 'GET'} ${endpoint}:`, error.message);
    throw error;
  }
};

export const api = {
  // Bootstrap & Health
  checkHealth: () => request('/health'),
  getBootstrap: () => request('/bootstrap'),

  // Products
  getProducts: (params = '') => request(`/products${params ? `?${params}` : ''}`),
  getProduct: (id) => request(`/products/${id}`),
  trackProductView: (identifier) => request(`/products/${encodeURIComponent(identifier)}/view`, { method: 'POST' }),
  createProduct: (data) => request('/products', { method: 'POST', body: JSON.stringify(data) }),
  bulkCreateProducts: (products, replaceExisting = false) => request('/products/bulk', { method: 'POST', body: JSON.stringify({ products, replaceExisting }) }),
  updateProduct: (id, data) => request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteProduct: (id) => request(`/products/${id}`, { method: 'DELETE' }),

  // Categories
  getCategories: () => request('/categories'),
  createCategory: (data) => request('/categories', { method: 'POST', body: JSON.stringify(data) }),
  bulkCreateCategories: (categories, replaceExisting = false) => request('/categories/bulk', { method: 'POST', body: JSON.stringify({ categories, replaceExisting }) }),
  updateCategory: (id, data) => request(`/categories/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteCategory: (id) => request(`/categories/${id}`, { method: 'DELETE' }),

  // Brands
  getBrands: () => request('/brands'),
  getBrand: (id) => request(`/brands/${id}`),
  createBrand: (data) => request('/brands', { method: 'POST', body: JSON.stringify(data) }),
  bulkCreateBrands: (brands, replaceExisting = false) => request('/brands/bulk', { method: 'POST', body: JSON.stringify({ brands, replaceExisting }) }),
  updateBrand: (id, data) => request(`/brands/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteBrand: (id) => request(`/brands/${id}`, { method: 'DELETE' }),

  // Orders
  getOrders: () => request('/orders'),
  getMyOrders: () => request('/orders/my-orders'),
  getMyDropshipOrders: () => request('/orders/my-dropship-orders'),
  getOrder: (id) => request(`/orders/${id}`),
  trackOrder: (orderNumber, contact) => request('/orders/track', { method: 'POST', body: JSON.stringify({ orderNumber, contact }) }),
  createOrder: (data) => request('/orders', { method: 'POST', body: JSON.stringify(data) }),
  updateOrderStatus: (id, status) => request(`/orders/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) }),
  updateAdminOrderStatus: (id, data) => request(`/admin/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify(data) }),
  arrangePartialDelivery: (id, data) => request(`/orders/${id}/arrange-delivery`, { method: 'POST', body: JSON.stringify(data) }),
  updateOrder: (id, data) => request(`/orders/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteOrder: (id) => request(`/orders/${id}`, { method: 'DELETE' }),

  // Banners
  getBanners: () => request('/banners'),
  createBanner: (data) => request('/banners', { method: 'POST', body: JSON.stringify(data) }),
  bulkCreateBanners: (banners, replaceExisting = false) => request('/banners/bulk', { method: 'POST', body: JSON.stringify({ banners, replaceExisting }) }),
  reorderBanners: (orderedIds) => request('/banners/reorder', { method: 'PUT', body: JSON.stringify({ orderedIds }) }),
  updateBanner: (id, data) => request(`/banners/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteBanner: (id) => request(`/banners/${id}`, { method: 'DELETE' }),

  // Reviews & Comments
  getReviews: (productId = '') => request(`/reviews${productId ? `?productId=${productId}` : ''}`),
  createReview: (data) => request('/reviews', { method: 'POST', body: JSON.stringify(data) }),
  deleteReview: (id) => request(`/reviews/${id}`, { method: 'DELETE' }),

  // Messages
  getMessages: () => request('/messages'),
  createMessage: (data) => request('/messages', { method: 'POST', body: JSON.stringify(data) }),
  markMessageRead: (id) => request(`/messages/${id}/read`, { method: 'PUT' }),
  deleteMessage: (id) => request(`/messages/${id}`, { method: 'DELETE' }),

  // Settings
  getSettings: () => request('/settings'),
  updateSettings: (data) => request('/settings', { method: 'PUT', body: JSON.stringify(data) }),

  // Coupons
  getPublicCoupons: () => request('/coupons/public'),
  getCoupons: () => request('/coupons'),
  createCoupon: (data) => request('/coupons', { method: 'POST', body: JSON.stringify(data) }),
  updateCoupon: (id, data) => request(`/coupons/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteCoupon: (id) => request(`/coupons/${id}`, { method: 'DELETE' }),

  // Pre-Orders (Admin)
  getPreOrders: () => request('/pre-orders'),
  createPreOrder: (data) => request('/pre-orders', { method: 'POST', body: JSON.stringify(data) }),
  updatePreOrder: (id, data) => request(`/pre-orders/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deletePreOrder: (id) => request(`/pre-orders/${id}`, { method: 'DELETE' }),
  validateCoupon: (code, items) => request('/coupons/validate', { method: 'POST', body: JSON.stringify({ code, items }) }),

  // Vendors
  getVendors: () => request('/vendors'),
  createVendor: (data) => request('/vendors', { method: 'POST', body: JSON.stringify(data) }),
  updateVendor: (id, data) => request(`/vendors/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteVendor: (id) => request(`/vendors/${id}`, { method: 'DELETE' }),
  loginVendor: (email, password) => request('/vendors/login', { method: 'POST', body: JSON.stringify({ email, password }) }),

  // Dropshippers
  getDropshippers: () => request('/dropshippers'),
  createDropshipper: (data) => request('/dropshippers', { method: 'POST', body: JSON.stringify(data) }),
  updateDropshipper: (id, data) => request(`/dropshippers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteDropshipper: (id) => request(`/dropshippers/${id}`, { method: 'DELETE' }),
  loginDropshipper: (email, password) => request('/dropshippers/login', { method: 'POST', body: JSON.stringify({ email, password }) }),

  // Customers (Shoppers)
  getCustomers: () => request('/customers'),
  getCustomer: (id) => request(`/customers/${id}`),
  registerCustomer: (data) => request('/customers/register', { method: 'POST', body: JSON.stringify(data) }),
  loginCustomer: (email, password) => request('/customers/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  googleLoginCustomer: (credential) => request('/auth/google', { method: 'POST', body: JSON.stringify({ credential }) }),
  updateCustomer: (id, data) => request(`/customers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteCustomer: (id) => request(`/customers/${id}`, { method: 'DELETE' }),

  // Admin Authentication (Managed via MongoDB Atlas)
  loginAdmin: (email, password) => request('/admin/login', { method: 'POST', body: JSON.stringify({ email, password }) }),

  // Courier - Fardar Express Domestic (FED)
  getFardarConfig: () => request('/courier/fardar/config'),
  getFardarCities: () => request('/courier/fardar/cities'),
  createFardarPickup: (orderId, parcelWeight = '1', parcelDescription = '', options = {}) =>
    request('/courier/fardar/pickup', {
      method: 'POST',
      body: JSON.stringify({ orderId, parcelWeight, parcelDescription, ...options })
    }),
  createFardarExistingPickup: (orderId, waybillId, parcelWeight = '1', parcelDescription = '') =>
    request('/courier/fardar/existing-pickup', {
      method: 'POST',
      body: JSON.stringify({ orderId, waybillId, parcelWeight, parcelDescription })
    }),
  createBatchFardarPickup: (orderIds, options = {}) =>
    request('/courier/fardar/batch-pickup', {
      method: 'POST',
      body: JSON.stringify({ orderIds, ...options })
    }),
  createDirectFardarPickup: (data) =>
    request('/courier/fardar/direct-pickup', {
      method: 'POST',
      body: JSON.stringify(data)
    })
};

