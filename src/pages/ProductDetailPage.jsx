import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/common/ProductCard';
import { ProductBarcode } from '../components/common/ProductBarcode';
import { ProductDetailSkeleton } from '../components/common/ProductSkeleton';
import { optimizeProductImage, getProductSrcSet } from '../utils/imageOptimizer';
import { proxyImageUrl } from '../utils/imageProxy';
import { createSlug, toSlug, getBrandPath, getCategoryPath } from '../utils/productUrl';
import {
  buildProductSeoTitle,
  buildProductMetaDescription,
  buildProductAlternateNames,
  buildProductOfferSchema,
  getPrimaryProductSize,
  buildProductDisplayHeading,
  buildProductImageAlt
} from '../utils/productSeo';
import { SEO } from '../components/common/SEO';
import { api } from '../services/api';
import {
  getVisibleVariantSections,
  getEffectiveVariantPricing,
  computeUnitPriceLabel
} from '../utils/variantHelpers';
import { sanitizeNameInput, validateName } from '../utils/formValidation';
import {
  Star,
  ShoppingBag,
  MessageCircle,
  Truck,
  ShieldCheck,
  RotateCcw,
  Plus,
  Minus,
  Check,
  Share2,
  ChevronRight,
  ChevronLeft,
  Maximize2,
  X,
  ZoomIn,
  ZoomOut,
  Calendar,
  Play
} from 'lucide-react';

export const matchesProductSlugOrIdentifier = (p, identifier) => {
  if (!p || !identifier) return false;
  const decoded = decodeURIComponent(String(identifier)).trim().toLowerCase();
  const cleanTarget = toSlug(decoded);

  // 1. Direct ID / MongoDB _id match
  if (
    String(p.id || '').toLowerCase() === decoded ||
    String(p.id || '') === String(identifier) ||
    String(p._id || '') === String(identifier)
  ) {
    return true;
  }

  // 2. Explicit product.slug match (both raw and toSlug)
  if (p.slug) {
    const pSlugLower = String(p.slug).toLowerCase().trim();
    if (pSlugLower === decoded || pSlugLower === cleanTarget || toSlug(p.slug) === cleanTarget) {
      return true;
    }
  }

  // 3. Generated slug from product.name / product.title
  const pName = String(p.name || p.title || '').trim().toLowerCase();
  if (pName) {
    if (toSlug(pName) === cleanTarget || toSlug(pName) === toSlug(decoded)) {
      return true;
    }
    if (pName === decoded || pName === cleanTarget) {
      return true;
    }
  }

  // 4. Barcode match
  if (p.barcode && String(p.barcode).trim().toLowerCase() === cleanTarget) {
    return true;
  }

  return false;
};

export const ProductDetailPage = () => {
  const { id, productSlug } = useParams();
  const rawParam = productSlug || id || '';
  const navigate = useNavigate();
  const {
    products,
    reviews = [],
    addReview,
    addToCart,
    formatPrice,
    getWhatsAppProductLink,
    showToast,
    loading = false
  } = useStore();

  // Helper to find initial product from SSR window.__INITIAL_DATA__ or StoreContext
  const findInitialProduct = () => {
    if (!rawParam) return null;
    // 1. Check window.__INITIAL_DATA__?.product first (immediate SSR hydration)
    if (typeof window !== 'undefined' && window.__INITIAL_DATA__?.type === 'product' && window.__INITIAL_DATA__?.product) {
      const ssrProduct = window.__INITIAL_DATA__.product;
      if (matchesProductSlugOrIdentifier(ssrProduct, rawParam)) {
        return ssrProduct;
      }
    }
    // 2. Check StoreContext products if already populated
    if (Array.isArray(products) && products.length > 0) {
      const foundInStore = products.find(p => matchesProductSlugOrIdentifier(p, rawParam));
      if (foundInStore) return foundInStore;
    }
    return null;
  };

  const [currentProduct, setCurrentProduct] = useState(() => findInitialProduct());
  const [isFetchingProduct, setIsFetchingProduct] = useState(() => !findInitialProduct());
  const [hasFetchFailed, setHasFetchFailed] = useState(false);

  // Sync or fetch product when route param or store products change
  useEffect(() => {
    if (!rawParam) {
      setCurrentProduct(null);
      setIsFetchingProduct(false);
      setHasFetchFailed(true);
      return;
    }

    // 1. Check live StoreContext products first so recent database updates override SSR snapshot
    if (Array.isArray(products) && products.length > 0) {
      const found = products.find(p => matchesProductSlugOrIdentifier(p, rawParam));
      if (found) {
        setCurrentProduct(found);
        setIsFetchingProduct(false);
        setHasFetchFailed(false);
        return;
      }
    }

    // 2. Fallback to window.__INITIAL_DATA__?.product during initial SSR hydration
    if (typeof window !== 'undefined' && window.__INITIAL_DATA__?.type === 'product' && window.__INITIAL_DATA__?.product) {
      const ssrProduct = window.__INITIAL_DATA__.product;
      if (matchesProductSlugOrIdentifier(ssrProduct, rawParam)) {
        setCurrentProduct(ssrProduct);
        setIsFetchingProduct(false);
        setHasFetchFailed(false);
        return;
      }
    }

    // 3. Not in SSR or store: fetch from /api/products/:slug
    let isMounted = true;
    setIsFetchingProduct(true);
    setHasFetchFailed(false);

    const fetchProductFromApi = async () => {
      try {
        const cleanSlug = toSlug(rawParam);
        let data = await api.getProduct(encodeURIComponent(rawParam)).catch(() => null);
        if (!data && cleanSlug && cleanSlug !== rawParam) {
          data = await api.getProduct(encodeURIComponent(cleanSlug)).catch(() => null);
        }

        if (!isMounted) return;

        if (data && (data.id || data._id || data.name)) {
          setCurrentProduct(data);
          setHasFetchFailed(false);
        } else {
          setCurrentProduct(null);
          setHasFetchFailed(true);
        }
      } catch (err) {
        if (!isMounted) return;
        setCurrentProduct(null);
        setHasFetchFailed(true);
      } finally {
        if (isMounted) {
          setIsFetchingProduct(false);
        }
      }
    };

    fetchProductFromApi();

    const productFaqs = Array.isArray(product?.faqs)
    ? product.faqs.filter((f) => f && String(f.q || '').trim() && String(f.a || '').trim())
    : [];

  const faqSchema = productFaqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: productFaqs.map((f) => ({
      '@type': 'Question',
      name: String(f.q).trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: String(f.a).trim()
      }
    }))
  } : null;

  const combinedSchema = [productSchema, faqSchema].filter(Boolean);

  return () => {
      isMounted = false;
    };
  }, [rawParam, products]);

  const product = currentProduct;

  // Client-side canonical 301-equivalent redirect for numeric IDs or unhyphenated slugs
  useEffect(() => {
    if (product) {
      const canonicalSlug = (product.slug && toSlug(product.slug)) || toSlug(product.name || product.title || product.id);
      if (canonicalSlug && rawParam !== canonicalSlug) {
        navigate(`/product/${canonicalSlug}`, { replace: true });
      }
    }
  }, [product, rawParam, navigate]);

  // Track customer view once per browser tab session for admin analytics
  useEffect(() => {
    const identifier = product?.id || product?.slug || product?._id;
    if (!identifier) return;
    const storageKey = `viewed_prod_${identifier}`;
    try {
      if (sessionStorage.getItem(storageKey)) return;
      sessionStorage.setItem(storageKey, '1');
    } catch {
      // Ignore sessionStorage restrictions in private mode
    }
    api.trackProductView(identifier).catch(() => {});
  }, [product?.id, product?.slug, product?._id]);

  const [selectedImage, setSelectedImage] = useState('');
  const [activeVideoUrl, setActiveVideoUrl] = useState('');
  const [showAllThumbnails, setShowAllThumbnails] = useState(false);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [publicCoupons, setPublicCoupons] = useState([]);
  const [copiedCouponCode, setCopiedCouponCode] = useState('');

  useEffect(() => {
    api.getPublicCoupons()
      .then((data) => {
        if (Array.isArray(data)) setPublicCoupons(data);
      })
      .catch(() => {});
  }, []);
  const [activeTab, setActiveTab] = useState('description');
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);

  // Live Review / Comment Form State
  const [newReviewAuthor, setNewReviewAuthor] = useState('');
  const [newReviewCity, setNewReviewCity] = useState('');
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewComment, setNewReviewComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    const authorErr = validateName(newReviewAuthor, 'Your Name');
    if (authorErr) {
      showToast(authorErr, 'error');
      return;
    }
    if (!newReviewComment.trim()) {
      showToast('Please enter your name and comment', 'error');
      return;
    }
    setIsSubmittingReview(true);
    await addReview({
      productId: product?.id,
      author: newReviewAuthor.trim(),
      city: newReviewCity.trim() || 'Colombo',
      rating: newReviewRating,
      comment: newReviewComment.trim()
    });
    setNewReviewAuthor('');
    setNewReviewCity('');
    setNewReviewComment('');
    setNewReviewRating(5);
    setIsSubmittingReview(false);
  };

  useEffect(() => {
    if (product) {
      setSelectedImage(product.image);
      setActiveVideoUrl('');
      setShowAllThumbnails(false);
      const { sizeOptions, colorOptions, showSizes, showColors } = getVisibleVariantSections(product);
      setSelectedSize(showSizes && sizeOptions[0] ? sizeOptions[0].label : '');
      setSelectedColor(showColors && colorOptions[0] ? colorOptions[0].name : '');
      setQuantity(1);
      window.scrollTo(0, 0);
    }
  }, [product, id]);

  const galleryImages = (product?.images && product.images.length > 0)
    ? product.images
    : [product?.image].filter(Boolean);

  const productVideos = Array.isArray(product?.videos) && product.videos.length > 0
    ? product.videos.filter(Boolean)
    : (product?.videoUrl ? [product.videoUrl] : []);

  const MAX_VISIBLE_THUMBS = 5;
  const visibleThumbnails = showAllThumbnails
    ? galleryImages
    : galleryImages.slice(0, MAX_VISIBLE_THUMBS);
  const hiddenThumbCount = Math.max(0, galleryImages.length - MAX_VISIBLE_THUMBS);

  const currentImageIndex = Math.max(0, galleryImages.indexOf(selectedImage));

  const handlePrevImage = (e) => {
    e?.stopPropagation();
    if (galleryImages.length <= 1) return;
    setIsZoomed(false);
    const prevIndex = (currentImageIndex - 1 + galleryImages.length) % galleryImages.length;
    setSelectedImage(galleryImages[prevIndex]);
  };

  const handleNextImage = (e) => {
    e?.stopPropagation();
    if (galleryImages.length <= 1) return;
    setIsZoomed(false);
    const nextIndex = (currentImageIndex + 1) % galleryImages.length;
    setSelectedImage(galleryImages[nextIndex]);
  };

  // Mobile swipe handling
  const [touchStartX, setTouchStartX] = useState(null);
  const [touchStartY, setTouchStartY] = useState(null);

  const handleTouchStart = (e) => {
    if (e.touches && e.touches.length === 1) {
      setTouchStartX(e.touches[0].clientX);
      setTouchStartY(e.touches[0].clientY);
    }
  };

  const handleTouchEnd = (e) => {
    if (touchStartX === null || !e.changedTouches || e.changedTouches.length === 0) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX;
    const deltaY = e.changedTouches[0].clientY - touchStartY;

    // Significant horizontal swipe (> 35px and more horizontal than vertical)
    if (Math.abs(deltaX) > 35 && Math.abs(deltaX) > Math.abs(deltaY) * 1.3) {
      if (deltaX < 0) {
        handleNextImage();
      } else {
        handlePrevImage();
      }
    }
    setTouchStartX(null);
    setTouchStartY(null);
  };

  // Keyboard navigation for image cycling & lightbox
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (galleryImages.length > 1) {
        if (e.key === 'ArrowLeft') {
          handlePrevImage();
        } else if (e.key === 'ArrowRight') {
          handleNextImage();
        }
      }
      if (e.key === 'Escape' && isLightboxOpen) {
        setIsLightboxOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const productFaqs = Array.isArray(product?.faqs)
    ? product.faqs.filter((f) => f && String(f.q || '').trim() && String(f.a || '').trim())
    : [];

  const faqSchema = productFaqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: productFaqs.map((f) => ({
      '@type': 'Question',
      name: String(f.q).trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: String(f.a).trim()
      }
    }))
  } : null;

  const combinedSchema = [productSchema, faqSchema].filter(Boolean);

  return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentImageIndex, galleryImages, isLightboxOpen]);

  // Loading state: Show skeleton while fetching product from API or while store is initializing
  if (isFetchingProduct || (!product && loading)) {
    return <ProductDetailSkeleton />;
  }

  // Not Found state: ONLY render after API request completes and returns null / 404
  if (!product || hasFetchFailed) {
    const productFaqs = Array.isArray(product?.faqs)
    ? product.faqs.filter((f) => f && String(f.q || '').trim() && String(f.a || '').trim())
    : [];

  const faqSchema = productFaqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: productFaqs.map((f) => ({
      '@type': 'Question',
      name: String(f.q).trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: String(f.a).trim()
      }
    }))
  } : null;

  const combinedSchema = [productSchema, faqSchema].filter(Boolean);

  return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <h2 className="font-heading text-2xl font-bold text-slate-800">Product Not Found</h2>
        <p className="text-sm text-slate-500 mt-2">The item you are looking for may have been moved or is unavailable.</p>
        <Link to="/shop" className="mt-6 inline-block px-6 py-2.5 rounded-xl bg-cyan-600 text-white text-sm font-semibold">
          Return to Shop
        </Link>
      </div>
    );
  }

  const { showSizes, showColors, sizeOptions, colorOptions } = getVisibleVariantSections(product);
  const {
    price: effectivePrice,
    oldPrice: effectiveOldPrice,
    discountPercent
  } = getEffectiveVariantPricing(product, selectedSize, selectedColor);

  const relatedProducts = products
    .filter(p => p.category === product.category && p.id !== product.id)
    .slice(0, 4);

  const handleAddToCart = () => {
    const productWithVariantPrice = effectivePrice !== Number(product.price || 0)
      ? { ...product, price: effectivePrice, oldPrice: effectiveOldPrice }
      : product;
    addToCart(productWithVariantPrice, selectedSize || 'Standard', selectedColor || 'Default', quantity);
  };

  const handleWhatsAppOrder = () => {
    const productWithVariantPrice = effectivePrice !== Number(product.price || 0)
      ? { ...product, price: effectivePrice, oldPrice: effectiveOldPrice }
      : product;
    const url = getWhatsAppProductLink(productWithVariantPrice, selectedSize || 'Standard', selectedColor || 'Default', quantity);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: product.name,
        text: `Check out ${product.name} on HAVEITALL!`,
        url: window.location.href,
      }).catch(() => { });
    } else {
      navigator.clipboard.writeText(window.location.href);
      showToast('Product link copied to clipboard!');
    }
  };

  const canonicalSlug = product ? (product.slug || createSlug(product.name || product.title || product.id)) : '';
  const canonicalUrl = canonicalSlug ? `https://haveitall.lk/product/${canonicalSlug}` : 'https://haveitall.lk/shop';
  const brandName = product?.brand || 'HaveItAll';
  const seoTitle = product
    ? buildProductSeoTitle(product)
    : 'Product Not Found | HaveItAll.lk';
  const seoDescription = product
    ? buildProductMetaDescription(product)
    : 'Shop 100% authentic global skincare & cosmetics at haveitall.lk with islandwide Cash on Delivery in Sri Lanka.';
  const alternateNames = product ? buildProductAlternateNames(product) : [];
  const primarySize = product ? getPrimaryProductSize(product) : '';
  const displayHeading = product ? buildProductDisplayHeading(product) : '';

  const rawProductGallery = product
    ? [product.image, ...(Array.isArray(product.images) ? product.images : [])].filter(
        img => img && typeof img === 'string' && !img.startsWith('data:') && !img.startsWith('blob:')
      )
    : [];
  const proxiedProductImages = Array.from(
    new Set(rawProductGallery.map(img => proxyImageUrl(img, { absolute: true, fallback: 'https://haveitall.lk/haveitall-logo.webp' })))
  );
  const primarySeoImage = proxiedProductImages[0] || 'https://haveitall.lk/haveitall-logo.webp';

  const productSpecificReviews = product
    ? reviews.filter(r =>
        r && (
          (product.id && String(r.productId || '') === String(product.id)) ||
          (product._id && String(r.productId || '') === String(product._id))
        )
      )
    : [];

  const productSchema = product ? {
    '@context': 'https://schema.org/',
    '@type': 'Product',
    name: displayHeading || product.name,
    url: canonicalUrl,
    ...(alternateNames.length > 0 ? { alternateName: alternateNames } : {}),
    category: product.category || 'Skincare',
    ...(primarySize ? { size: primarySize } : {}),
    image: proxiedProductImages.length > 0 ? proxiedProductImages : [primarySeoImage],
    description: product.description || seoDescription,
    sku: String(product.barcode || product.id || canonicalSlug),
    mpn: String(product.barcode || product.id || canonicalSlug),
    brand: {
      '@type': 'Brand',
      name: brandName
    },
    offers: buildProductOfferSchema(product, canonicalUrl),
    ...(productSpecificReviews.length > 0 ? {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: (
          productSpecificReviews.reduce((acc, r) => acc + Number(r.rating || 5), 0) / productSpecificReviews.length
        ).toFixed(1),
        reviewCount: String(productSpecificReviews.length),
        bestRating: '5',
        worstRating: '1'
      },
      review: productSpecificReviews.slice(0, 10).map(r => ({
        '@type': 'Review',
        author: {
          '@type': 'Person',
          name: r.author || 'Verified Customer'
        },
        reviewRating: {
          '@type': 'Rating',
          ratingValue: String(r.rating || 5),
          bestRating: '5',
          worstRating: '1'
        },
        reviewBody: r.comment || '',
        ...(r.date ? { datePublished: String(r.date).split('T')[0] } : {})
      }))
    } : (Number(product.reviews || 0) > 0 && Number(product.rating || 0) > 0 ? {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: String(product.rating),
        reviewCount: String(product.reviews),
        bestRating: '5',
        worstRating: '1'
      }
    } : {}))
  } : null;

  const productFaqs = Array.isArray(product?.faqs)
    ? product.faqs.filter((f) => f && String(f.q || '').trim() && String(f.a || '').trim())
    : [];

  const faqSchema = productFaqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: productFaqs.map((f) => ({
      '@type': 'Question',
      name: String(f.q).trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: String(f.a).trim()
      }
    }))
  } : null;

  const combinedSchema = [productSchema, faqSchema].filter(Boolean);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2.5 sm:pt-3.5 pb-10 sm:pb-12">
      <SEO
        title={seoTitle}
        description={seoDescription}
        canonical={canonicalUrl}
        image={primarySeoImage}
        imageWidth="1000"
        imageHeight="1000"
        type="product"
        productPrice={product?.price}
        schema={combinedSchema.length === 1 ? combinedSchema[0] : combinedSchema}
      />
      {/* Breadcrumbs */}
      <nav className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-slate-500 mb-2.5 sm:mb-4 overflow-x-auto no-scrollbar py-0.5 whitespace-nowrap">
        <Link to="/" className="hover:text-cyan-700">Home</Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <Link to="/shop" className="hover:text-cyan-700">Shop</Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <Link to={getCategoryPath(product.category)} className="hover:text-cyan-700">
          {product.category}
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="text-slate-800 font-semibold truncate max-w-xs">{product.name}</span>
      </nav>

      {/* Product Main Display: 50% Product Image Side + 50% Details Side */}
      <div className="flex flex-col lg:flex-row gap-8 lg:gap-12 items-start">
        {/* 50% Product Image Gallery Side */}
        <div className="w-full lg:w-1/2 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3.5 sm:gap-4 items-start">
            {/* Left Vertical Square Thumbnail Rail */}
            {(galleryImages.length > 0 || productVideos.length > 0) && (
              <div className="hidden sm:flex sm:flex-col gap-2.5 w-16 shrink-0 py-0.5">
                {visibleThumbnails.map((img, idx) => {
                  const isActive = !activeVideoUrl && selectedImage === img;
                  const productFaqs = Array.isArray(product?.faqs)
    ? product.faqs.filter((f) => f && String(f.q || '').trim() && String(f.a || '').trim())
    : [];

  const faqSchema = productFaqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: productFaqs.map((f) => ({
      '@type': 'Question',
      name: String(f.q).trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: String(f.a).trim()
      }
    }))
  } : null;

  const combinedSchema = [productSchema, faqSchema].filter(Boolean);

  return (
                    <React.Fragment key={`${img}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveVideoUrl('');
                          setSelectedImage(img);
                        }}
                        onMouseEnter={() => {
                          if (!activeVideoUrl) setSelectedImage(img);
                        }}
                        className={`relative w-16 h-16 rounded-xl transition-all shrink-0 overflow-hidden cursor-pointer flex items-center justify-center ${
                          isActive
                            ? 'border-2 border-[#0e86a4] ring-1 ring-[#0e86a4]/20 shadow-xs'
                            : 'border border-slate-200/90 hover:border-slate-300'
                        }`}
                        title={`View angle ${idx + 1}`}
                      >
                        <img
                          src={optimizeProductImage(img, 320, 90)}
                          alt={buildProductImageAlt(product, idx)}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          decoding="async"
                        />
                      </button>

                      {/* Optional Video Thumbnail Slot right below first thumbnail */}
                      {idx === 0 && productVideos.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveVideoUrl(productVideos[0])}
                          className="flex flex-col items-center gap-1 group/vid cursor-pointer shrink-0"
                          title={`Watch ${productVideos.length} product video${productVideos.length > 1 ? 's' : ''}`}
                        >
                          <div className={`w-16 h-16 rounded-xl bg-[#3d292a] flex items-center justify-center shadow-xs transition-all ${
                            activeVideoUrl
                              ? 'border-2 border-[#0e86a4] ring-1 ring-[#0e86a4]/20'
                              : 'border border-slate-200/50 group-hover/vid:bg-[#4e3536]'
                          }`}>
                            <span className="w-8 h-8 rounded-full bg-white/85 flex items-center justify-center shadow-xs">
                              <Play className="w-4 h-4 text-[#3d292a] fill-[#3d292a] ml-0.5" />
                            </span>
                          </div>
                          <span className="text-[9px] font-bold uppercase tracking-tight text-slate-700 leading-none">
                            {productVideos.length} VIDEO{productVideos.length > 1 ? 'S' : ''}
                          </span>
                        </button>
                      )}
                    </React.Fragment>
                  );
                })}

                {/* Overflow +N Tile */}
                {!showAllThumbnails && hiddenThumbCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllThumbnails(true)}
                    className="w-16 h-16 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200/90 text-slate-700 font-semibold text-sm flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    title={`Show ${hiddenThumbCount} more image${hiddenThumbCount > 1 ? 's' : ''}`}
                  >
                    +{hiddenThumbCount}
                  </button>
                )}
              </div>
            )}

            {/* Main Showcase Image: Sharp square without container, curve, or white spaces */}
            <div
              className="relative flex-1 w-full aspect-square flex items-center justify-center overflow-hidden group select-none"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              {activeVideoUrl ? (
                <div className="w-full aspect-square flex items-center justify-center bg-black overflow-hidden relative">
                  <video
                    src={activeVideoUrl}
                    controls
                    autoPlay
                    className="w-full h-full object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setActiveVideoUrl('')}
                    className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-white/90 text-slate-900 text-xs font-bold shadow-md cursor-pointer"
                  >
                    Back to Photos
                  </button>
                </div>
              ) : (
                <img
                  src={optimizeProductImage(selectedImage || product.image, 2400, 95)}
                  srcSet={getProductSrcSet(selectedImage || product.image)}
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  alt={buildProductImageAlt(product, currentImageIndex)}
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  className="w-full h-full object-contain block cursor-zoom-in select-none"
                  style={{ imageRendering: '-webkit-optimize-contrast', transform: 'translateZ(0)' }}
                  onClick={() => setIsLightboxOpen(true)}
                />
              )}

              {/* Mobile Navigation Zones: Left 25% = Prev, Center 50% = Full Size, Right 25% = Next */}
              {!activeVideoUrl && (galleryImages.length > 1 ? (
                <div className="sm:hidden absolute inset-0 z-10 flex">
                  <div
                    onClick={handlePrevImage}
                    className="w-1/4 h-full cursor-pointer active:bg-black/5 transition-colors"
                    aria-label="Previous photo"
                  />
                  <div
                    onClick={() => setIsLightboxOpen(true)}
                    className="w-1/2 h-full cursor-pointer active:bg-black/5 transition-colors"
                    aria-label="View full size photo"
                  />
                  <div
                    onClick={handleNextImage}
                    className="w-1/4 h-full cursor-pointer active:bg-black/5 transition-colors"
                    aria-label="Next photo"
                  />
                </div>
              ) : (
                <div
                  onClick={() => setIsLightboxOpen(true)}
                  className="sm:hidden absolute inset-0 z-10 cursor-pointer active:bg-black/5 transition-colors"
                  aria-label="View full size photo"
                />
              ))}

              {/* Top-Left Coral Discount Badge + Optional Product Badge */}
              <div className="absolute top-3.5 left-3.5 sm:top-4 sm:left-4 flex flex-col items-start gap-1.5 z-20 pointer-events-none">
                {discountPercent && (
                  <span className="px-3 py-1 text-xs font-bold rounded-md bg-[#eb5b4c] text-white shadow-2xs tracking-wide">
                    {discountPercent}% OFF
                  </span>
                )}
                {product.badge && (
                  <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-md uppercase tracking-wider bg-slate-900/90 text-white shadow-2xs">
                    {product.badge}
                  </span>
                )}
              </div>

              {/* Hover-only Fullscreen Zoom button (clean white canvas at rest) */}
              {!activeVideoUrl && (
                <button
                  type="button"
                  onClick={() => setIsLightboxOpen(true)}
                  className="hidden sm:flex absolute top-3.5 right-3.5 items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/95 hover:bg-white text-slate-700 shadow-sm opacity-0 group-hover:opacity-100 transition-all z-20 hover:scale-105 cursor-pointer border border-slate-200/80"
                  title="Click to View Full Size 4K Image"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-slate-700" />
                </button>
              )}

              {/* Next / Previous Floating Arrows: Desktop hover only */}
              {!activeVideoUrl && galleryImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevImage}
                    className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 hover:bg-white text-slate-800 shadow-md border border-slate-100 opacity-0 group-hover:opacity-100 transition-all hover:scale-105 z-20 items-center justify-center cursor-pointer"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft className="w-4 h-4 text-slate-800" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextImage}
                    className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 hover:bg-white text-slate-800 shadow-md border border-slate-100 opacity-0 group-hover:opacity-100 transition-all hover:scale-105 z-20 items-center justify-center cursor-pointer"
                    aria-label="Next photo"
                  >
                    <ChevronRight className="w-4 h-4 text-slate-800" />
                  </button>
                </>
              )}

              {/* Mobile Swipe Dot Indicators */}
              {!activeVideoUrl && galleryImages.length > 1 && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 sm:hidden z-20 pointer-events-none">
                  {galleryImages.map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-1.5 rounded-full transition-all ${idx === currentImageIndex ? 'w-5 bg-[#0e86a4]' : 'w-1.5 bg-slate-300'
                        }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Barcode Section Below the Product Image */}
          <div className="w-full">
            <ProductBarcode product={product} />
          </div>
        </div>

        {/* 50% Product Info & Actions Column (Sticky on Desktop) */}
        <div className="w-full lg:w-1/2 lg:sticky lg:top-24 space-y-6 self-start">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 flex-wrap">
                {product.brand && (
                  <Link
                    to={getBrandPath(product.brand)}
                    className="text-xs font-bold uppercase tracking-wider text-cyan-800 bg-cyan-100/70 hover:bg-cyan-200/80 px-2.5 py-0.5 rounded-full transition-colors"
                  >
                    {product.brand}
                  </Link>
                )}
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {product.category}
                </span>
              </div>
              <button
                onClick={handleShare}
                className="p-2 rounded-full hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors"
                title="Share Product"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>

            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
              {displayHeading}
            </h1>

            {/* Rating & Expiry Date */}
            <div className="flex items-center gap-2.5 mt-2.5 flex-wrap">
              <div className="flex items-center gap-1 text-amber-500 text-xs font-bold bg-amber-50 px-2 py-0.5 rounded-md">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                <span>{product.rating}</span>
                <span className="text-slate-400 font-normal">({product.reviews} reviews)</span>
              </div>
              {Boolean(product.hasExpiryDate && product.expiryDate) && (
                <span className="text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 rounded-md flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-600" />
                  <span>Expires: <strong className="font-bold">{product.expiryDate}</strong></span>
                </span>
              )}
            </div>
          </div>

          {/* Price */}
          <div className="p-4 rounded-2xl bg-cyan-50/50 border border-cyan-100 flex items-baseline gap-3">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              {formatPrice(effectivePrice)}
            </span>
            {effectiveOldPrice && effectiveOldPrice > effectivePrice && (
              <span className="text-sm text-slate-400 line-through">
                {formatPrice(effectiveOldPrice)}
              </span>
            )}
            <span className="text-xs text-emerald-700 font-semibold ml-auto">
              {product.inStock ? 'In Stock (Ready to Dispatch)' : 'Pre-order Available'}
            </span>
          </div>

          {/* Available Coupons for this Product */}
          {(() => {
            const applicable = publicCoupons.filter((c) => {
              if (!c || c.isActive === false) return false;
              if (c.scope === 'all') return true;
              if (c.scope === 'product') {
                const productFaqs = Array.isArray(product?.faqs)
    ? product.faqs.filter((f) => f && String(f.q || '').trim() && String(f.a || '').trim())
    : [];

  const faqSchema = productFaqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: productFaqs.map((f) => ({
      '@type': 'Question',
      name: String(f.q).trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: String(f.a).trim()
      }
    }))
  } : null;

  const combinedSchema = [productSchema, faqSchema].filter(Boolean);

  return (c.targetProductIds || []).some(
                  (id) => String(id) === String(product.id) || String(id) === String(product._id)
                );
              }
              if (c.scope === 'brand') {
                const productFaqs = Array.isArray(product?.faqs)
    ? product.faqs.filter((f) => f && String(f.q || '').trim() && String(f.a || '').trim())
    : [];

  const faqSchema = productFaqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: productFaqs.map((f) => ({
      '@type': 'Question',
      name: String(f.q).trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: String(f.a).trim()
      }
    }))
  } : null;

  const combinedSchema = [productSchema, faqSchema].filter(Boolean);

  return (c.targetBrands || []).some(
                  (b) => String(b).toLowerCase() === String(product.brand || '').toLowerCase()
                );
              }
              if (c.scope === 'category') {
                const productFaqs = Array.isArray(product?.faqs)
    ? product.faqs.filter((f) => f && String(f.q || '').trim() && String(f.a || '').trim())
    : [];

  const faqSchema = productFaqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: productFaqs.map((f) => ({
      '@type': 'Question',
      name: String(f.q).trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: String(f.a).trim()
      }
    }))
  } : null;

  const combinedSchema = [productSchema, faqSchema].filter(Boolean);

  return (c.targetCategories || []).some(
                  (cat) => String(cat).toLowerCase() === String(product.category || '').toLowerCase()
                );
              }
              return false;
            });
            if (applicable.length === 0) return null;
            const productFaqs = Array.isArray(product?.faqs)
    ? product.faqs.filter((f) => f && String(f.q || '').trim() && String(f.a || '').trim())
    : [];

  const faqSchema = productFaqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: productFaqs.map((f) => ({
      '@type': 'Question',
      name: String(f.q).trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: String(f.a).trim()
      }
    }))
  } : null;

  const combinedSchema = [productSchema, faqSchema].filter(Boolean);

  return (
              <div className="space-y-2">
                {applicable.map((c) => (
                  <div
                    key={c.id || c.code}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-amber-50/90 border border-amber-200/80 text-xs"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 font-bold tracking-wide font-mono border border-amber-300/70">
                        {c.code}
                      </span>
                      <span className="font-semibold text-slate-800">
                        {c.discountType === 'fixed'
                          ? `${formatPrice(c.discountValue)} OFF`
                          : `${c.discountValue}% OFF`}
                      </span>
                      {c.minOrderAmount > 0 && (
                        <span className="text-slate-500">
                          (Min. order {formatPrice(c.minOrderAmount)})
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(c.code);
                        setCopiedCouponCode(c.code);
                        setTimeout(() => setCopiedCouponCode(''), 2000);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-[11px] shrink-0 transition-colors cursor-pointer"
                    >
                      {copiedCouponCode === c.code ? 'Copied!' : 'Copy Code'}
                    </button>
                  </div>
                ))}
              </div>
            );
          })()}

          {/* Colour Shade Card Selector (shown only for colour-shade products) */}
          {showColors && colorOptions.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-sm text-slate-500 font-medium">
                  Colour:{' '}
                  <span className="text-slate-900 font-bold uppercase tracking-tight">
                    {selectedColor || colorOptions[0]?.name}
                  </span>
                </label>
              </div>
              <div className="flex gap-2.5 overflow-x-auto pb-1.5 no-scrollbar">
                {colorOptions.map((colorObj) => {
                  const isSelected = selectedColor === colorObj.name;
                  const productFaqs = Array.isArray(product?.faqs)
    ? product.faqs.filter((f) => f && String(f.q || '').trim() && String(f.a || '').trim())
    : [];

  const faqSchema = productFaqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: productFaqs.map((f) => ({
      '@type': 'Question',
      name: String(f.q).trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: String(f.a).trim()
      }
    }))
  } : null;

  const combinedSchema = [productSchema, faqSchema].filter(Boolean);

  return (
                    <button
                      key={colorObj.name}
                      type="button"
                      onClick={() => setSelectedColor(colorObj.name)}
                      className={`w-[126px] sm:w-[138px] shrink-0 rounded-xl transition-all cursor-pointer flex flex-col justify-between overflow-hidden text-left ${
                        isSelected
                          ? 'border-2 border-blue-600 bg-blue-50/50 shadow-xs'
                          : 'border border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      {/* Top Color Swatch */}
                      <div className="p-2 pb-1.5 relative">
                        <div
                          className="aspect-square w-full rounded-lg relative overflow-hidden border border-black/5"
                          style={{ backgroundColor: colorObj.hex }}
                        >
                          {colorObj.image && (
                            <img
                              src={optimizeProductImage(colorObj.image, 300, 90)}
                              alt={colorObj.name}
                              className="w-full h-full object-cover"
                            />
                          )}
                          {colorObj.badge && (
                            <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-blue-600 text-white text-[9px] font-extrabold uppercase tracking-wide shadow-xs">
                              {colorObj.badge}
                            </span>
                          )}
                          {isSelected && (
                            <span className="absolute top-0 right-0 bg-white rounded-bl-lg px-1.5 py-1 shadow-2xs flex items-center justify-center">
                              <Check className="w-3.5 h-3.5 text-blue-600 stroke-[3]" />
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Middle Shade Name & Finish */}
                      <div className="px-2.5 pb-2">
                        <div className="text-xs sm:text-[13px] font-bold text-slate-900 truncate leading-snug">
                          {colorObj.name}
                        </div>
                        {colorObj.finish && (
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {colorObj.finish}
                          </div>
                        )}
                      </div>

                      {/* Bottom Price Divider */}
                      <div className="border-t border-slate-200/80 px-2.5 py-2 flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-slate-900">
                          {formatPrice(colorObj.price)}
                        </span>
                        {colorObj.oldPrice && colorObj.oldPrice > colorObj.price && (
                          <span className="text-[11px] text-slate-400 line-through">
                            {formatPrice(colorObj.oldPrice)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Size Card Selector (shown only for size products) */}
          {showSizes && sizeOptions.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex justify-between items-center">
                <label className="text-sm text-slate-500 font-medium">
                  Size{sizeOptions[0]?.packLabel ? ` (${sizeOptions[0].packLabel})` : ' (Pack of 1)'}:{' '}
                  <span className="text-slate-900 font-bold">
                    {selectedSize || sizeOptions[0]?.label}
                  </span>
                </label>
              </div>
              <div className="flex gap-2.5 overflow-x-auto pb-1.5 no-scrollbar">
                {sizeOptions.map((sizeObj) => {
                  const isSelected = selectedSize === sizeObj.label;
                  const unitLabel = computeUnitPriceLabel(sizeObj.label, sizeObj.price);
                  const sizePctOff = sizeObj.oldPrice && sizeObj.oldPrice > sizeObj.price
                    ? Math.round(((sizeObj.oldPrice - sizeObj.price) / sizeObj.oldPrice) * 100)
                    : null;

                  const productFaqs = Array.isArray(product?.faqs)
    ? product.faqs.filter((f) => f && String(f.q || '').trim() && String(f.a || '').trim())
    : [];

  const faqSchema = productFaqs.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: productFaqs.map((f) => ({
      '@type': 'Question',
      name: String(f.q).trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: String(f.a).trim()
      }
    }))
  } : null;

  const combinedSchema = [productSchema, faqSchema].filter(Boolean);

  return (
                    <button
                      key={sizeObj.label}
                      type="button"
                      onClick={() => setSelectedSize(sizeObj.label)}
                      className={`min-w-[126px] sm:min-w-[144px] shrink-0 rounded-xl transition-all cursor-pointer flex flex-col justify-between overflow-hidden text-left ${
                        isSelected
                          ? 'border-2 border-blue-600 bg-blue-50/50 shadow-xs'
                          : 'border border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      {/* Top Size & Checkmark */}
                      <div className="px-3 pt-3 pb-2.5 relative flex-1 flex flex-col justify-center">
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-blue-600 stroke-[3] absolute top-2.5 right-2.5" />
                        )}
                        {sizeObj.badge && (
                          <span className="inline-block self-start mb-1 px-2 py-0.5 rounded-full bg-blue-600 text-white text-[9px] font-extrabold uppercase tracking-wide">
                            {sizeObj.badge}
                          </span>
                        )}
                        <div className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight pr-4">
                          {sizeObj.label}
                        </div>
                      </div>

                      {/* Bottom Price & Unit Rate */}
                      <div className="border-t border-slate-200/80 px-3 py-2.5">
                        <div className="flex items-baseline gap-1.5 flex-wrap">
                          <span className="text-xs sm:text-sm font-bold text-slate-900">
                            {formatPrice(sizeObj.price)}
                          </span>
                          {sizeObj.oldPrice && sizeObj.oldPrice > sizeObj.price && (
                            <span className="text-[11px] text-slate-400 line-through">
                              {formatPrice(sizeObj.oldPrice)}
                            </span>
                          )}
                          {sizePctOff && (
                            <span className="text-[11px] font-semibold text-emerald-600">
                              ({sizePctOff}% off)
                            </span>
                          )}
                        </div>
                        {unitLabel && (
                          <div className="text-[11px] text-slate-500 mt-0.5 font-medium">
                            {unitLabel}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity and Actions */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-3">
              <div className="flex items-center border border-slate-200 rounded-xl bg-white p-1">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 text-sm font-bold text-slate-900">{quantity}</span>
                <button
                  onClick={() => setQuantity(quantity + 1)}
                  className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Add to Cart */}
              <button
                onClick={handleAddToCart}
                className="flex-1 py-3.5 px-6 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-sm shadow-md hover:shadow-cyan-600/20 transition-all flex items-center justify-center gap-2"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Add to Cart</span>
              </button>
            </div>

            {/* Direct WhatsApp Ordering */}
            <button
              onClick={handleWhatsAppOrder}
              className="w-full py-3.5 px-6 rounded-xl border border-emerald-500/50 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-bold text-sm transition-colors flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-5 h-5 text-emerald-600" />
              <span>Instant Order via WhatsApp</span>
            </button>
          </div>

          {/* Delivery & Assurance Perks */}
          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-slate-100 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-cyan-600 shrink-0" />
              <span>Islandwide 3-5 days delivery</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-cyan-600 shrink-0" />
              <span>100% Authentic Products</span>
            </div>
          </div>

          {/* Product Form / Formulation Attribute */}
          {(product.formulation || product.fabric) && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
              <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px] shrink-0">Product Form / Formulation:</span>
              <span className="text-slate-600 font-medium leading-relaxed">{product.formulation || product.fabric}</span>
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen High-Res Lightbox Modal */}
      {isLightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex flex-col justify-between p-3 sm:p-6 animate-in fade-in duration-200 select-none"
          onClick={() => {
            setIsLightboxOpen(false);
            setIsZoomed(false);
          }}
        >
          {/* Lightbox Header */}
          <div className="flex items-center justify-between text-white z-20 pb-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3">
              <span className="font-heading font-bold text-sm sm:text-base text-white truncate max-w-xs sm:max-w-md">
                {product.name}
              </span>
              <span className="text-xs text-slate-300 font-mono bg-white/10 px-2.5 py-0.5 rounded-full">
                {currentImageIndex + 1} / {galleryImages.length}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {/* 100% Zoom Toggle Button */}
              <button
                type="button"
                onClick={() => setIsZoomed(!isZoomed)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-all hover:scale-105 cursor-pointer border border-white/10"
                title={isZoomed ? "Fit to Screen" : "Zoom to 100% Full Size"}
              >
                {isZoomed ? (
                  <>
                    <ZoomOut className="w-3.5 h-3.5 text-cyan-400" />
                    <span className="text-[11px]">Fit Screen</span>
                  </>
                ) : (
                  <>
                    <ZoomIn className="w-3.5 h-3.5 text-cyan-400" />
                    <span className="text-[11px]">100% Zoom</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsLightboxOpen(false);
                  setIsZoomed(false);
                }}
                className="p-2 rounded-full bg-white/10 hover:bg-white/25 text-white transition-colors cursor-pointer"
                title="Close (Esc)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Lightbox Main Image & Arrows */}
          <div
            className={`relative flex-1 flex items-center justify-center p-1 sm:p-4 ${
              isZoomed ? 'overflow-auto cursor-zoom-out' : 'overflow-hidden cursor-zoom-in'
            }`}
            onClick={(e) => {
              e.stopPropagation();
              setIsZoomed(!isZoomed);
            }}
          >
            {galleryImages.length > 1 && (
              <button
                type="button"
                onClick={handlePrevImage}
                className="absolute left-2 sm:left-6 p-3 rounded-full bg-white/10 hover:bg-white/30 text-white transition-all hover:scale-110 z-20 cursor-pointer shadow-lg backdrop-blur-xs"
                aria-label="Previous"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            <img
              src={optimizeProductImage(selectedImage || product.image, 3840, 96)}
              srcSet={getProductSrcSet(selectedImage || product.image)}
              alt={`${product.name} - ${product.brand || 'HaveItAll'} Sri Lanka`}
              decoding="async"
              className={`transition-all duration-300 rounded-lg shadow-2xl ${
                isZoomed
                  ? 'max-h-none max-w-none w-auto h-auto scale-100 sm:scale-125 object-contain select-none cursor-zoom-out'
                  : 'max-h-[80vh] max-w-[92vw] object-contain cursor-zoom-in'
              }`}
              style={{ imageRendering: '-webkit-optimize-contrast' }}
            />

            {galleryImages.length > 1 && (
              <button
                type="button"
                onClick={handleNextImage}
                className="absolute right-2 sm:right-6 p-3 rounded-full bg-white/10 hover:bg-white/30 text-white transition-all hover:scale-110 z-20 cursor-pointer shadow-lg backdrop-blur-xs"
                aria-label="Next"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* Lightbox Thumbnails Strip */}
          {galleryImages.length > 1 && (
            <div
              className="flex items-center justify-center gap-2 overflow-x-auto py-2 z-10 no-scrollbar"
              onClick={(e) => e.stopPropagation()}
            >
              {galleryImages.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedImage(img)}
                  className={`w-14 h-16 rounded-md overflow-hidden border-2 transition-all shrink-0 ${selectedImage === img
                    ? 'border-cyan-400 scale-105 shadow-md'
                    : 'border-transparent opacity-50 hover:opacity-100'
                    }`}
                >
                  <img
                    src={optimizeProductImage(img, 240, 90)}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Detail Tabs */}
      <div className="mt-16 pt-8 border-t border-slate-200">
        <div className="flex gap-6 border-b border-slate-200 overflow-x-auto pb-2">
          {[
            { id: 'description', label: 'Product Details' },
            { id: 'care', label: 'Usage & Storage' },
            { id: 'shipping', label: 'Islandwide Shipping' },
            { id: 'reviews', label: `Reviews (${product.reviews})` }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 text-sm font-bold whitespace-nowrap transition-colors relative ${activeTab === tab.id
                ? 'text-cyan-700'
                : 'text-slate-400 hover:text-slate-700'
                }`}
            >
              {tab.label}
              {activeTab === tab.id && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-600 rounded-full" />
              )}
            </button>
          ))}
        </div>

        <div className="py-6 text-sm text-slate-600 leading-relaxed max-w-3xl">
          {activeTab === 'description' && (
            <div className="space-y-4">
              {product.description ? (
                <div className="text-sm text-slate-600 leading-relaxed space-y-3.5">
                  {product.description
                    .split(/\r?\n/)
                    .map(line => line.trim())
                    .filter(line => line.length > 0)
                    .map((paragraph, idx) => (
                      <p key={idx} className="leading-relaxed">
                        {paragraph}
                      </p>
                    ))}
                </div>
              ) : (
                <p className="text-sm text-slate-400 italic">No detailed description available.</p>
              )}
            </div>
          )}

          {activeTab === 'care' && (
            <div className="space-y-3">
              <h4 className="font-bold text-slate-800">Usage & Storage Guidelines:</h4>
              <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-600">
                <li>Store in a cool, dry place away from direct sunlight and heat to preserve active ingredients.</li>
                <li>Keep caps, pumps, and lids tightly closed after every use to prevent oxidation and contamination.</li>
                <li>Perform a small patch test on your inner arm prior to full facial or skin application.</li>
                <li>Check the batch expiration date printed on the packaging for optimal potency and freshness.</li>
              </ul>
            </div>
          )}

          {activeTab === 'shipping' && (
            <div className="space-y-3">
              <h4 className="font-bold text-slate-800">Sri Lanka Islandwide Delivery Policy</h4>
              <p className="text-xs">
                We deliver to all districts in Sri Lanka including Colombo, Kandy, Galle, Jaffna, Gampaha, and Kurunegala within 3 to 5 business days.
              </p>
              <ul className="list-disc pl-5 space-y-1 text-xs">
                <li><strong>Free Shipping:</strong> On all orders totaling LKR 5,000 or more.</li>
                <li><strong>Standard Flat Rate:</strong> LKR 450 for smaller parcels.</li>
                <li><strong>Cash on Delivery (COD):</strong> Available at checkout across most major postal codes.</li>
                <li><strong>WhatsApp Tracking:</strong> Receive live courier waybill tracking updates on WhatsApp.</li>
              </ul>
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="space-y-6">
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-cyan-50/50">
                <div className="text-center">
                  <span className="text-3xl font-extrabold text-slate-900">{product.rating}</span>
                  <div className="flex text-amber-400 mt-1 justify-center">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
                    ))}
                  </div>
                  <span className="text-[11px] text-slate-500">Overall Rating</span>
                </div>
                <div className="h-10 w-px bg-cyan-200" />
                <p className="text-xs text-slate-600">
                  100% of customers recommend this item for special occasions, festive gatherings, and gifting.
                </p>
              </div>

              {/* Review List */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Customer Reviews ({reviews.filter(r => !r.productId || r.productId === product.id || r.productId === 'general').length})
                </h4>
                <div className="space-y-3">
                  {reviews
                    .filter(r => !r.productId || r.productId === product.id || r.productId === 'general')
                    .map((rev, idx) => (
                      <div key={rev.id || idx} className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/60 text-xs">
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-cyan-700 text-white flex items-center justify-center font-bold text-[10px]">
                              {rev.avatar || rev.author?.slice(0, 2).toUpperCase() || 'CU'}
                            </span>
                            <span className="font-bold text-slate-800">{rev.author}</span>
                            <span className="text-slate-400 text-[11px]">({rev.city || 'Sri Lanka'})</span>
                          </div>
                          <div className="flex text-amber-400">
                            {[...Array(rev.rating || 5)].map((_, i) => (
                              <Star key={i} className="w-3 h-3 fill-amber-400" />
                            ))}
                          </div>
                        </div>
                        <p className="text-slate-600 leading-relaxed">{rev.comment}</p>
                        <span className="text-[10px] text-slate-400 mt-1 block">{rev.date}</span>
                      </div>
                    ))}
                </div>
              </div>

              {/* Interactive Write a Review / Comment Form */}
              <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm">
                <h4 className="text-sm font-bold text-slate-900 mb-1">Leave a Review or Comment</h4>
                <p className="text-xs text-slate-500 mb-4">Share your feedback on product results, formula texture, and scent.</p>

                <form onSubmit={handleReviewSubmit} className="space-y-3">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xs font-medium text-slate-700">Your Rating:</span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setNewReviewRating(star)}
                          className="focus:outline-none"
                        >
                          <Star className={`w-4 h-4 ${star <= newReviewRating ? 'text-amber-400 fill-amber-400' : 'text-slate-300'}`} />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Your Name *"
                      required
                      value={newReviewAuthor}
                      onChange={(e) => setNewReviewAuthor(sanitizeNameInput(e.target.value))}
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-cyan-600"
                    />
                    <input
                      type="text"
                      placeholder="City / District (e.g. Colombo, Kandy)"
                      value={newReviewCity}
                      onChange={(e) => setNewReviewCity(e.target.value)}
                      className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-cyan-600"
                    />
                  </div>

                  <textarea
                    rows={3}
                    placeholder="Write your review or comment about this item... *"
                    required
                    value={newReviewComment}
                    onChange={(e) => setNewReviewComment(e.target.value)}
                    className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-cyan-600 resize-none"
                  />

                  <button
                    type="submit"
                    disabled={isSubmittingReview}
                    className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors flex items-center gap-1.5"
                  >
                    <span>{isSubmittingReview ? 'Saving to MongoDB...' : 'Submit Review'}</span>
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Product Q&A / FAQs Section */}
      {productFaqs.length > 0 && (
        <section className="mt-10 sm:mt-14 bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-7 shadow-xs">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 mb-4">
            Frequently Asked Questions
          </h2>
          <div className="divide-y divide-slate-100">
            {productFaqs.map((faq, idx) => (
              <div key={idx} className="py-3.5 first:pt-0 last:pb-0">
                <h3 className="text-sm font-bold text-slate-900 mb-1">
                  {faq.q}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                  {faq.a}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Related Products Section */}
      {relatedProducts.length > 0 && (
        <div className="mt-16 pt-12 border-t border-slate-200">
          <div className="flex justify-between items-end mb-6">
            <div>
              <span className="text-xs uppercase font-bold tracking-widest text-cyan-700">More From</span>
              <h3 className="font-heading text-2xl font-bold text-slate-900 mt-0.5">{product.category}</h3>
            </div>
            <Link to={`/shop?category=${encodeURIComponent(product.category)}`} className="text-xs font-bold text-cyan-700 hover:underline">
              View All &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
