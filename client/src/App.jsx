import React, { useEffect, Suspense, lazy } from 'react';
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { CartDrawer } from './components/common/CartDrawer';
import { WhatsAppFloatingButton } from './components/common/WhatsAppFloatingButton';
import { ToastContainer } from './components/common/ToastContainer';

// Core Storefront Pages (Eagerly loaded for instant LCP)
import { HomePage } from './pages/HomePage';
import { ShopPage } from './pages/ShopPage';
import { DepartmentPage } from './pages/DepartmentPage';
import { BrandsPage } from './pages/BrandsPage';
import { BrandPage } from './pages/BrandPage';
import { ProductDetailPage } from './pages/ProductDetailPage';

// Non-Critical Storefront Pages (Lazy-loaded)
const CartPage = lazy(() => import('./pages/CartPage').then(m => ({ default: m.CartPage })));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage').then(m => ({ default: m.CheckoutPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then(m => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then(m => ({ default: m.ContactPage })));
const PoliciesPage = lazy(() => import('./pages/PoliciesPage').then(m => ({ default: m.PoliciesPage })));
const CustomerAuthPage = lazy(() => import('./pages/CustomerAuthPage').then(m => ({ default: m.CustomerAuthPage })));
const CustomerProfilePage = lazy(() => import('./pages/CustomerProfilePage').then(m => ({ default: m.CustomerProfilePage })));
const TrackOrderPage = lazy(() => import('./pages/TrackOrderPage').then(m => ({ default: m.TrackOrderPage })));

// Admin Pages (Lazy-loaded)
const AdminLogin = lazy(() => import('./pages/admin/AdminLogin').then(m => ({ default: m.AdminLogin })));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout').then(m => ({ default: m.AdminLayout })));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const AdminProducts = lazy(() => import('./pages/admin/AdminProducts').then(m => ({ default: m.AdminProducts })));
const AdminCategories = lazy(() => import('./pages/admin/AdminCategories').then(m => ({ default: m.AdminCategories })));
const AdminBrands = lazy(() => import('./pages/admin/AdminBrands').then(m => ({ default: m.AdminBrands })));
const AdminOrders = lazy(() => import('./pages/admin/AdminOrders').then(m => ({ default: m.AdminOrders })));
const AdminProductAnalytics = lazy(() => import('./pages/admin/AdminProductAnalytics').then(m => ({ default: m.AdminProductAnalytics })));
const AdminCoupons = lazy(() => import('./pages/admin/AdminCoupons').then(m => ({ default: m.AdminCoupons })));
const AdminPreOrders = lazy(() => import('./pages/admin/AdminPreOrders').then(m => ({ default: m.AdminPreOrders })));
const AdminVendors = lazy(() => import('./pages/admin/AdminVendors').then(m => ({ default: m.AdminVendors })));
const AdminDropshippers = lazy(() => import('./pages/admin/AdminDropshippers').then(m => ({ default: m.AdminDropshippers })));
const AdminBanners = lazy(() => import('./pages/admin/AdminBanners').then(m => ({ default: m.AdminBanners })));
const AdminMessages = lazy(() => import('./pages/admin/AdminMessages').then(m => ({ default: m.AdminMessages })));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings').then(m => ({ default: m.AdminSettings })));
const AdminSeoHomepageQa = lazy(() => import('./pages/admin/AdminSeoHomepageQa').then(m => ({ default: m.AdminSeoHomepageQa })));

// Multi-Vendor Pages (Lazy-loaded)
const VendorLogin = lazy(() => import('./pages/vendor/VendorLogin').then(m => ({ default: m.VendorLogin })));
const VendorLayout = lazy(() => import('./pages/vendor/VendorLayout').then(m => ({ default: m.VendorLayout })));
const VendorDashboard = lazy(() => import('./pages/vendor/VendorDashboard').then(m => ({ default: m.VendorDashboard })));

// Dropshipper Pages (Lazy-loaded)
const DropshipperLogin = lazy(() => import('./pages/dropshipper/DropshipperLogin').then(m => ({ default: m.DropshipperLogin })));
const DropshipperLayout = lazy(() => import('./pages/dropshipper/DropshipperLayout').then(m => ({ default: m.DropshipperLayout })));
const DropshipperDashboard = lazy(() => import('./pages/dropshipper/DropshipperDashboard').then(m => ({ default: m.DropshipperDashboard })));

// Scroll to top helper
function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

export function App() {
  const location = useLocation();
  const isPortalRoute =
    location.pathname.startsWith('/admin') ||
    location.pathname.startsWith('/vendor') ||
    location.pathname.startsWith('/dropshipper');

  return (
    <div className="min-h-screen flex flex-col bg-[#f8fcfe] text-[#0c182c]">
      <ScrollToTop />

      {/* Show Storefront Navbar & Footer only for customer routes */}
      {!isPortalRoute && <Navbar />}

      <div className="flex-1">
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center"><div className="w-8 h-8 border-2 border-[#B8925A] border-t-transparent rounded-full animate-spin" /></div>}>
        <Routes>
          {/* Storefront Customer Routes */}
          <Route path="/" element={<HomePage />} />
          <Route path="/shop" element={<ShopPage />} />
          <Route path="/products" element={<ShopPage />} />
          <Route path="/category/:categorySlug" element={<ShopPage />} />
          <Route path="/cosmetics" element={<DepartmentPage department="Cosmetics" />} />
          <Route path="/cosmatics" element={<Navigate to="/cosmetics" replace />} />
          <Route path="/appliances" element={<DepartmentPage department="Appliances" />} />
          <Route path="/applieances" element={<Navigate to="/appliances" replace />} />
          <Route path="/fashion" element={<DepartmentPage department="Fashion" />} />
          <Route path="/brands" element={<BrandsPage />} />
          <Route path="/brand/:brandSlug" element={<BrandPage />} />
          <Route path="/brand/:brandName" element={<BrandPage />} />
          <Route path="/product/:productSlug" element={<ProductDetailPage key={location.pathname} />} />
          <Route path="/product/:id" element={<ProductDetailPage key={location.pathname} />} />
          <Route path="/collections" element={<Navigate to="/shop" replace />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/wishlist" element={<Navigate to="/shop" replace />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/return-policy" element={<PoliciesPage />} />
          <Route path="/shipping-returns" element={<PoliciesPage />} />
          <Route path="/privacy-policy" element={<PoliciesPage />} />
          <Route path="/terms-of-service" element={<PoliciesPage />} />
          <Route path="/terms" element={<PoliciesPage />} />
          <Route path="/login" element={<CustomerAuthPage />} />
          <Route path="/register" element={<CustomerAuthPage />} />
          <Route path="/profile" element={<CustomerProfilePage />} />
          <Route path="/account" element={<CustomerProfilePage />} />
          <Route path="/orders" element={<CustomerProfilePage />} />
          <Route path="/track-order" element={<TrackOrderPage />} />
          <Route path="/order-tracking" element={<TrackOrderPage />} />

          {/* Multi-Vendor Routes */}
          <Route path="/vendor/login" element={<VendorLogin />} />
          <Route path="/vendor" element={<VendorLayout />}>
            <Route index element={<VendorDashboard />} />
            <Route path="products" element={<VendorDashboard />} />
            <Route path="orders" element={<VendorDashboard />} />
            <Route path="payouts" element={<VendorDashboard />} />
            <Route path="settings" element={<VendorDashboard />} />
          </Route>

          {/* Dropshipper Routes */}
          <Route path="/dropshipper/login" element={<DropshipperLogin />} />
          <Route path="/dropshipper" element={<DropshipperLayout />}>
            <Route index element={<DropshipperDashboard />} />
            <Route path="cart" element={<DropshipperDashboard />} />
            <Route path="orders" element={<DropshipperDashboard />} />
            <Route path="wallet" element={<DropshipperDashboard />} />
            <Route path="settings" element={<DropshipperDashboard />} />
          </Route>

          {/* Admin Routes */}
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboard />} />
            <Route path="products" element={<AdminProducts />} />
            <Route path="categories" element={<AdminCategories />} />
            <Route path="brands" element={<AdminBrands />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="product-analytics" element={<AdminProductAnalytics />} />
            <Route path="coupons" element={<AdminCoupons />} />
            <Route path="pre-orders" element={<AdminPreOrders />} />
            <Route path="vendors" element={<AdminVendors />} />
            <Route path="dropshippers" element={<AdminDropshippers />} />
            <Route path="banners" element={<AdminBanners />} />
            <Route path="scroll-images" element={<AdminBanners />} />
            <Route path="messages" element={<AdminMessages />} />
            <Route path="settings" element={<AdminSettings />} />
            <Route path="seo" element={<AdminSeoHomepageQa />} />
            <Route path="seo/homepage-qa" element={<AdminSeoHomepageQa />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<HomePage />} />
        </Routes>
        </Suspense>
      </div>

      {!isPortalRoute && <Footer />}

      {/* Global Interactive Overlays */}
      {!isPortalRoute && (
        <>
          <CartDrawer />
          <WhatsAppFloatingButton />
        </>
      )}
      <ToastContainer />
    </div>
  );
}

export default App;
