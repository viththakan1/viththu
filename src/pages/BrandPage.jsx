import React, { useState, useMemo, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/common/ProductCard';
import { ProductGridSkeleton } from '../components/common/ProductSkeleton';
import { createSlug, toSlug } from '../utils/productUrl';
import { SEO } from '../components/common/SEO';
import {
  buildBrandSeoTitle,
  buildBrandMetaDescription,
  buildBrandHeading,
  buildBrandIntroCopy
} from '../utils/productSeo';
import { optimizeBannerImage, getBannerSrcSet } from '../utils/imageOptimizer';
import { proxyImageUrl } from '../utils/imageProxy';
import {
  ChevronRight,
  ChevronDown,
  Sparkles,
  ShoppingBag,
  ArrowLeft,
  HelpCircle,
  ShieldCheck,
  Truck,
  MapPin,
  Building2,
  Globe,
  CheckCircle2
} from 'lucide-react';

export const BrandPage = () => {
  const { brandSlug, brandName } = useParams();
  const rawParam = brandSlug || brandName || '';
  const navigate = useNavigate();
  const { brands = [], products = [], loading = false } = useStore();

  // Hydration support: use SSR initial data if StoreContext is still initializing
  const ssrInitialData = typeof window !== 'undefined' ? window.__INITIAL_DATA__ : null;
  const effectiveBrands = brands.length > 0
    ? brands
    : (ssrInitialData?.brands?.length ? ssrInitialData.brands : (ssrInitialData?.brand ? [ssrInitialData.brand] : []));
  const effectiveProducts = products.length > 0
    ? products
    : (ssrInitialData?.brandProducts || ssrInitialData?.products || []);

  const normalizeMatch = (str = '') => String(str || '').toLowerCase().trim().replace(/[^a-z0-9]/g, '');

  const decodedBrandName = useMemo(() => {
    return rawParam ? decodeURIComponent(rawParam).trim() : '';
  }, [rawParam]);

  // Find registered brand or derive fallback brand metadata
  const brandData = useMemo(() => {
    const rawLower = decodedBrandName.toLowerCase();
    const isChicnutrix = rawLower === 'chicnutrix';
    const targetNorm = normalizeMatch(decodedBrandName);

    const found = effectiveBrands.find((b) => {
      if (!b || !b.name) return false;
      const bSlug = b.slug || toSlug(b.name);
      return (
        normalizeMatch(bSlug) === targetNorm ||
        normalizeMatch(b.name) === targetNorm ||
        bSlug === toSlug(decodedBrandName) ||
        b.slug === decodedBrandName ||
        b.name?.toLowerCase() === rawLower ||
        String(b.id) === decodedBrandName
      );
    });

    if (found) {
      return {
        ...found,
        name: isChicnutrix ? 'Chicnutrix' : found.name,
        slug: found.slug || toSlug(found.name)
      };
    }

    // Check if brand exists in any product
    const prodWithBrand = effectiveProducts.find(p => p.brand && normalizeMatch(p.brand) === targetNorm);
    const displayName = prodWithBrand?.brand || (
      isChicnutrix
        ? 'Chicnutrix'
        : decodedBrandName
            .split(/[-_]+/)
            .map(w => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ')
    );

    return {
      id: `brand-${toSlug(decodedBrandName)}`,
      slug: toSlug(decodedBrandName),
      name: displayName,
      logo: '',
      banner: '',
      origin: '',
      description: `Official authentic ${displayName} products on HaveItAll.lk with islandwide delivery in Sri Lanka.`,
      featured: true
    };
  }, [effectiveBrands, effectiveProducts, decodedBrandName]);

  const canonicalBrandSlug = useMemo(() => {
    return brandData?.slug || toSlug(brandData?.name || decodedBrandName);
  }, [brandData, decodedBrandName]);

  // Client-side 301-equivalent redirect to clean canonical slug
  useEffect(() => {
    if (canonicalBrandSlug && rawParam !== canonicalBrandSlug && normalizeMatch(rawParam) === normalizeMatch(canonicalBrandSlug)) {
      navigate(`/brand/${canonicalBrandSlug}`, { replace: true });
    }
  }, [canonicalBrandSlug, rawParam, navigate]);

  // All products belonging to this specific brand (space-normalized match handles UV Doux, Uvdoux, uv-doux)
  const allBrandProducts = useMemo(() => {
    const targetNorm = normalizeMatch(canonicalBrandSlug || brandData.name);
    return effectiveProducts.filter((p) => {
      if (!p || !p.brand || p.isDeleted === true || p.status === 'inactive') return false;
      const pNorm = normalizeMatch(p.brand);
      return (
        pNorm === targetNorm ||
        toSlug(p.brand) === canonicalBrandSlug ||
        p.brand.toLowerCase() === brandData.name.toLowerCase()
      );
    });
  }, [effectiveProducts, canonicalBrandSlug, brandData.name]);

  // Categories available specifically for this brand's products
  const brandCategories = useMemo(() => {
    const cats = new Set();
    allBrandProducts.forEach((p) => {
      const c = (p.category || '').trim();
      if (c) cats.add(c);
    });
    return ['All', ...Array.from(cats)];
  }, [allBrandProducts]);

  // Filter states
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('All');
  const [openFaq, setOpenFaq] = useState(0); // First FAQ open by default
  const [faqCategoryFilter, setFaqCategoryFilter] = useState('All');

  // Brand-tailored FAQs (uses manually defined brand Q&As if present, otherwise smart defaults)
  const brandFaqs = useMemo(() => {
    if (Array.isArray(brandData.faqs) && brandData.faqs.length > 0) {
      return brandData.faqs;
    }
    return [
      {
        topic: 'Authenticity',
        q: `Are all ${brandData.name} products 100% authentic and original?`,
        a: `Yes, every creation under ${brandData.name} on haveitall.lk is imported directly from official brand websites and authorized global distribution channels. Each item arrives with its original manufacturer seal and verifiable batch code.`
      },
      {
        topic: 'Care Guide',
        q: `How do I store and use products from ${brandData.name}?`,
        a: `Store in a cool, dry place away from direct sunlight. Ensure caps, droppers, and lids are tightly closed after every use to preserve active ingredients, formula freshness, and efficacy.`
      },
      {
        topic: 'Geo & Delivery',
        q: `What is the estimated delivery time for ${brandData.name} in Sri Lanka?`,
        a: `Orders across Colombo and Western Province arrive within 24-48 hours. Island-wide dispatch across Kandy, Galle, Jaffna, and other regions takes 2-4 business days via tracked express couriers.`
      },
      {
        topic: 'Returns',
        q: `What is the return and exchange policy for ${brandData.name}?`,
        a: `We offer a hassle-free 7-day return window for unopened, sealed products in their original packaging. If you have questions about shade matching or formula suitability, our customer care team is available to assist.`
      },
      {
        topic: 'Personalized Support',
        q: `Can I request personalized product recommendations or bulk orders for ${brandData.name}?`,
        a: `Absolutely! HAVEITALL provides direct WhatsApp consultation for skincare regimen advice, authenticity verification, and bulk orders across Sri Lanka.`
      }
    ];
  }, [brandData.name, brandData.faqs]);

  // Dynamic SEO & AEO Structured Data (Schema.org JSON-LD for Google & AI Answer Engines)
  const schemaStructuredData = useMemo(() => {
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Brand',
          '@id': `https://haveitall.lk/brand/${canonicalBrandSlug}#brand`,
          'name': brandData.name,
          'description': brandData.description || `100% authentic skincare, cosmetics and lifestyle essentials by ${brandData.name}.`,
          'logo': proxyImageUrl(brandData.logo || allBrandProducts[0]?.image, { absolute: true, fallback: 'https://haveitall.lk/haveitall-logo.webp' }),
          'image': proxyImageUrl(brandData.banner || brandData.logo || allBrandProducts[0]?.image, { absolute: true, fallback: 'https://haveitall.lk/haveitall-logo.webp' }),
          'areaServed': {
            '@type': 'Country',
            'name': 'Sri Lanka'
          },
          'address': {
            '@type': 'PostalAddress',
            'addressLocality': brandData.origin || 'Colombo',
            'addressCountry': 'LK'
          }
        },
        {
          '@type': 'FAQPage',
          '@id': `https://haveitall.lk/brand/${canonicalBrandSlug}#faq`,
          'mainEntity': brandFaqs.map((faq) => ({
            '@type': 'Question',
            'name': faq.q,
            'acceptedAnswer': {
              '@type': 'Answer',
              'text': faq.a
            }
          }))
        },
        {
          '@type': 'CollectionPage',
          '@id': `https://haveitall.lk/brand/${canonicalBrandSlug}`,
          'name': `Buy ${brandData.name} Products in Sri Lanka | 100% Authentic | HaveItAll.lk`,
          'description': brandData.description,
          'numberOfItems': allBrandProducts.length,
          'mainEntity': {
            '@type': 'ItemList',
            'numberOfItems': allBrandProducts.length,
            'itemListElement': allBrandProducts.map((p, idx) => ({
              '@type': 'ListItem',
              'position': idx + 1,
              'item': {
                '@type': 'Product',
                'name': p.name,
                'url': `https://haveitall.lk/product/${p.slug || toSlug(p.name || p.id)}`,
                'image': proxyImageUrl(p.image || (Array.isArray(p.images) && p.images[0]) || '', { absolute: true, fallback: 'https://haveitall.lk/haveitall-logo.webp' }),
                'sku': String(p.barcode || p.id),
                'offers': {
                  '@type': 'Offer',
                  'priceCurrency': 'LKR',
                  'price': Number(p.price || 0),
                  'availability': p.inStock !== false ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
                }
              }
            }))
          }
        }
      ]
    };
  }, [brandData, canonicalBrandSlug, brandFaqs, allBrandProducts]);

  const seoTitle = buildBrandSeoTitle(brandData);
  const seoDescription = buildBrandMetaDescription(brandData, allBrandProducts);
  const brandHeading = buildBrandHeading(brandData);
  const brandIntro = buildBrandIntroCopy(brandData, allBrandProducts.length);
  const canonicalUrl = `https://haveitall.lk/brand/${canonicalBrandSlug}`;

  // Filtered brand products by category
  const displayedProducts = useMemo(() => {
    let result = [...allBrandProducts];

    // Filter by category
    if (selectedCategoryFilter !== 'All') {
      result = result.filter(
        (p) => (p.category || '').trim().toLowerCase() === selectedCategoryFilter.toLowerCase()
      );
    }

    return result;
  }, [allBrandProducts, selectedCategoryFilter]);

  // Banner image fallback if brand banner is missing: use first product image or empty
  const bannerImage =
    brandData.banner ||
    allBrandProducts[0]?.image ||
    '';

  return (
    <div className="min-h-screen bg-[#f8fcfe]">
      <SEO
        title={seoTitle}
        description={seoDescription}
        canonical={canonicalUrl}
        image={proxyImageUrl(brandData.logo || bannerImage, { absolute: true, fallback: 'https://haveitall.lk/haveitall-logo.webp' })}
        imageWidth="1000"
        imageHeight="1000"
        type="website"
        schema={schemaStructuredData}
      />
      {/* Brand Product Banner */}
      <section className="relative h-[20vh] min-h-[140px] sm:h-[35vh] sm:min-h-[290px] md:min-h-[340px] max-h-[440px] w-full overflow-hidden bg-slate-900 select-none">
        {/* Background Banner Image or High-Contrast Brand Header */}
        {bannerImage ? (
          <img
            src={optimizeBannerImage(bannerImage, 2560, 95)}
            srcSet={getBannerSrcSet(bannerImage)}
            sizes="100vw"
            alt={`${brandData.name} Banner`}
            decoding="async"
            fetchPriority="high"
            className="w-full h-full object-cover object-center pointer-events-none transition-opacity duration-300"
            style={{
              imageRendering: '-webkit-optimize-contrast',
              transform: 'translateZ(0)'
            }}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-r from-slate-900 via-cyan-950 to-slate-900 flex items-center justify-center">
            <h1 className="text-3xl md:text-5xl font-extrabold text-white tracking-wider uppercase opacity-90">
              {brandData.name}
            </h1>
          </div>
        )}
      </section>

      {/* Navigation Bar: Shown Below the Brand Banner Section */}
      <div className="bg-white border-b border-slate-200/80 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
          <nav className="flex items-center gap-1.5 text-xs sm:text-sm text-slate-500 font-medium">
            <Link to="/" className="hover:text-cyan-600 transition-colors">Home</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <Link to="/brands" className="hover:text-cyan-600 transition-colors">Brands</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-900 font-semibold truncate">{brandData.name}</span>
          </nav>

          <Link
            to="/brands"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Brands</span>
          </Link>
        </div>
      </div>

      {/* Main Content: Below the Banner Show That Brand Related Products */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Brand Heading & Topical Authenticity Intro */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-5 sm:p-6 mb-6 space-y-2">
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
            {brandHeading}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {brandIntro}
          </p>
        </div>

        {/* Category Filter Toolbar */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-xs p-3.5 sm:p-4 mb-6 space-y-3">
          {/* Product count heading */}
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-cyan-100/70 text-cyan-800">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-heading text-sm sm:text-base font-bold text-slate-900">
                {brandData.name} Collection
              </h3>
              <p className="text-[11px] text-slate-400">
                Showing {displayedProducts.length} of {allBrandProducts.length} products
              </p>
            </div>
          </div>

          {/* Category Filter Pills */}
          {brandCategories.length > 2 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-2.5 border-t border-slate-100 no-scrollbar">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1 shrink-0">
                Category:
              </span>
              {brandCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategoryFilter(cat)}
                  className={`px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    selectedCategoryFilter === cat
                      ? 'bg-cyan-600 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/70'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Products Grid: 2 per row on mobile, 3 on tablet, 4 on desktop */}
        {loading && allBrandProducts.length === 0 ? (
          <ProductGridSkeleton count={8} cols="grid-cols-2 md:grid-cols-3 lg:grid-cols-4" />
        ) : displayedProducts.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
            {displayedProducts.map((product, idx) => (
              <ProductCard key={product.id} product={product} eager={idx < 4} />
            ))}
          </div>
        ) : (
          /* Empty State */
          <div className="bg-white rounded-3xl border border-slate-100 p-12 text-center space-y-4 shadow-xs">
            <div className="w-14 h-14 rounded-full bg-cyan-50 text-cyan-600 flex items-center justify-center mx-auto">
              <ShoppingBag className="w-7 h-7" />
            </div>
            <div className="max-w-md mx-auto space-y-1">
              <h3 className="font-heading text-lg font-bold text-slate-900">
                No products found
              </h3>
              <p className="text-xs text-slate-500">
                {selectedCategoryFilter !== 'All'
                  ? `No products in ${brandData.name} under category "${selectedCategoryFilter}".`
                  : `Currently there are no products listed under ${brandData.name}.`}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              {selectedCategoryFilter !== 'All' && (
                <button
                  type="button"
                  onClick={() => setSelectedCategoryFilter('All')}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                >
                  Show All Categories
                </button>
              )}
              <Link
                to="/shop"
                className="px-5 py-2 text-xs font-bold rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white shadow-sm transition-colors"
              >
                Explore Full Shop Catalog
              </Link>
            </div>
          </div>
        )}

        {/* Dynamic SEO & AEO Structured Data (Schema.org JSON-LD for Google & AI Answer Engines) */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaStructuredData).replace(/</g, '\\u003c') }}
        />

        {/* ======================================================== */}
        {/* HIGH-VISIBILITY SEO / GEO / AEO FRIENDLY ABOUT BRAND     */}
        {/* ======================================================== */}
        <section
          aria-labelledby="brand-about-heading"
          itemScope
          itemType="https://schema.org/Brand"
          className="mt-14 sm:mt-16 bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-10 shadow-sm transition-all"
        >
          {/* Section Header with Semantic Metadata */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-100">
            <div className="flex items-start sm:items-center gap-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white border border-slate-200/80 p-1 overflow-hidden shrink-0 shadow-xs flex items-center justify-center">
                {brandData.logo ? (
                  <img
                    itemProp="logo"
                    src={proxyImageUrl(brandData.logo)}
                    alt={`${brandData.name} Official Emblem`}
                    className="w-full h-full object-cover rounded-xl"
                  />
                ) : (
                  <div className="w-full h-full bg-cyan-600 text-white font-bold text-xl rounded-xl flex items-center justify-center">
                    {brandData?.name ? brandData.name.slice(0, 1) : 'B'}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-50 border border-cyan-200 text-cyan-800 text-[10px] font-extrabold uppercase tracking-wider">
                    <Sparkles className="w-3 h-3 text-cyan-600" />
                    Official Brand Storefront
                  </span>
                  {brandData.origin && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-semibold">
                      <MapPin className="w-3 h-3 text-rose-500" />
                      <span itemProp="addressLocality">{brandData.origin}</span>
                    </span>
                  )}
                </div>

                <h2
                  id="brand-about-heading"
                  itemProp="name"
                  className="font-heading text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 mt-1 tracking-tight"
                >
                  About {brandData.name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 font-medium">
                  Official Brand Profile, Authenticity & Regional Sourcing
                </p>
              </div>
            </div>

            {/* Quick Regional / Geo Status Pill */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-2">
                <Globe className="w-3.5 h-3.5 text-cyan-600" />
                <span>Islandwide Sri Lanka & Global Delivery</span>
              </div>
              <div className="px-3.5 py-2 rounded-xl bg-cyan-50/80 border border-cyan-200 text-cyan-900 text-xs font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-700" />
                <span>{allBrandProducts.length} Authentic Products</span>
              </div>
            </div>
          </div>

          {/* High-Visibility Rich SEO Brand Narrative */}
          <div className="mt-6 space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-cyan-600" />
              Brand Overview & Authenticity Standards
            </h3>

            <div itemProp="description" className="text-sm text-slate-700 leading-relaxed space-y-3 font-normal max-w-4xl">
              <p className="text-slate-800 font-medium">
                {brandData.description ||
                  `${brandData.name} is a premier beauty and lifestyle brand specializing in authentic skincare formulas, high-performance cosmetics, and personal care essentials.`}
              </p>
              <p>
                Committed to genuine quality, every product under <strong>{brandData.name}</strong> undergoes rigorous batch and seal verification. From dermatologically tested skincare to clean cosmetics, our offerings celebrate radiant beauty and trusted formulas.
              </p>
              <p className="text-xs sm:text-sm text-slate-600 bg-cyan-50/40 border-l-2 border-cyan-500 p-3 rounded-r-xl">
                <strong>HAVEITALL Authenticity Certification:</strong> All items in this {brandData.name} showcase are directly imported through authorized brand distributions in {brandData.origin || 'global markets'}, guaranteeing verifiable batch codes, zero counterfeits, and sealed packaging.
              </p>
            </div>
          </div>

          {/* GEO & Trust Pillars Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-8 pt-6 border-t border-slate-100">
            <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-cyan-50/50 border border-cyan-100/70">
              <div className="p-2.5 rounded-xl bg-cyan-600 text-white shrink-0 shadow-xs">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900">100% Verified Authenticity</h4>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  Direct official imports with genuine batch codes and tamper seals.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-emerald-50/50 border border-emerald-100/70">
              <div className="p-2.5 rounded-xl bg-emerald-600 text-white shrink-0 shadow-xs">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900">Direct Global Sourcing</h4>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  Imported from official brand distributions in {brandData.origin || 'global markets'}.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-sky-50/50 border border-sky-100/70">
              <div className="p-2.5 rounded-xl bg-sky-600 text-white shrink-0 shadow-xs">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900">Tracked Express Islandwide</h4>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  Insured courier dispatch to all districts in Sri Lanka with SMS updates.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ======================================================== */}
        {/* HIGH-VISIBILITY SEO / GEO / AEO FRIENDLY BRAND Q/A       */}
        {/* ======================================================== */}
        <section
          aria-labelledby="brand-faq-heading"
          itemScope
          itemType="https://schema.org/FAQPage"
          className="mt-10 sm:mt-12 bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-10 shadow-sm"
        >
          <div className="text-center max-w-2xl mx-auto mb-8">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-50 border border-cyan-200 text-cyan-800 text-xs font-extrabold uppercase tracking-wider mb-2">
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Questions & Answers • AEO Knowledge Base</span>
            </div>
            <h3
              id="brand-faq-heading"
              className="font-heading text-xl sm:text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight"
            >
              Frequently Asked Questions about {brandData.name}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
              Clear, direct answers regarding product authenticity, regional delivery in Sri Lanka, storage instructions, and order assistance.
            </p>
          </div>

          {/* Interactive Semantic Q&A Accordion */}
          <div className="max-w-3xl mx-auto space-y-3.5">
            {brandFaqs.map((faq, index) => {
              const isOpen = openFaq === index;
              return (
                <div
                  key={index}
                  itemScope
                  itemProp="mainEntity"
                  itemType="https://schema.org/Question"
                  className={`border rounded-2xl overflow-hidden transition-all duration-200 ${
                    isOpen
                      ? 'border-cyan-300 bg-cyan-50/20 shadow-xs'
                      : 'border-slate-200/80 bg-slate-50/40 hover:bg-slate-50/80'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : index)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-semibold text-xs sm:text-sm text-slate-800 hover:text-cyan-700 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-lg bg-cyan-100 text-cyan-800 text-xs font-bold flex items-center justify-center shrink-0">
                        Q
                      </span>
                      <span itemProp="name" className="text-slate-900 font-bold">
                        {faq.q}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-cyan-600' : ''
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div
                      itemScope
                      itemProp="acceptedAnswer"
                      itemType="https://schema.org/Answer"
                      className="px-5 pb-4 pt-1 text-xs sm:text-sm text-slate-700 leading-relaxed border-t border-slate-100 bg-white"
                    >
                      <p itemProp="text" className="pl-9 text-slate-700">
                        {faq.a}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};

