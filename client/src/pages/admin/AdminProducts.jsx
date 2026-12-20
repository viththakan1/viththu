import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  X,
  Package,
  Check,
  Star,
  ExternalLink,
  ChevronDown,
  Award,
  Sparkles,
  Upload,
  Download,
  FileSpreadsheet,
  FileText,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  RefreshCw,
  Image as ImageIcon,
  Palette,
  Ruler,
  Calendar,
  Loader2,
  Eye,
  BarChart2,
  Ticket
} from 'lucide-react';
import { processImagesFor4K } from '../../utils/imageOptimizer';
import { DEPARTMENT_SUBCATEGORIES, matchesSubcategory } from '../../utils/departmentCategories';
import { isGenericColor, isGenericSize, resolveShadeHex } from '../../utils/variantHelpers';

export const AdminProducts = () => {
  const {
    products,
    categories,
    brands = [],
    addProduct,
    updateProduct,
    deleteProduct,
    bulkAddProducts,
    showToast,
    formatPrice
  } = useStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedBrand, setSelectedBrand] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [isProcessingImages, setIsProcessingImages] = useState(false);

  // Bulk Upload & Download States
  const [isBulkUploadModalOpen, setIsBulkUploadModalOpen] = useState(false);
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const [bulkFile, setBulkFile] = useState(null);
  const [parsedBulkProducts, setParsedBulkProducts] = useState([]);
  const [bulkUploadError, setBulkUploadError] = useState('');
  const [bulkImportMode, setBulkImportMode] = useState('append'); // 'append' | 'replace'
  const exportDropdownRef = useRef(null);

  // Close export dropdown when clicking outside
  useEffect(() => {
    const handleExportClickOutside = (event) => {
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(event.target)) {
        setIsExportDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleExportClickOutside);
    return () => document.removeEventListener('mousedown', handleExportClickOutside);
  }, []);

  // Auto-suggest brand dropdown state
  const [isBrandDropdownOpen, setIsBrandDropdownOpen] = useState(false);
  const brandDropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (brandDropdownRef.current && !brandDropdownRef.current.contains(event.target)) {
        setIsBrandDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Form State
  const initialForm = {
    name: '',
    category: 'Sunscreens',
    subCategories: ['Sunscreens'],
    subCategory: 'Sunscreens',
    brand: brands[0]?.name || '',
    barcode: '',
    price: '',
    oldPrice: '',
    fabric: '',
    stockQty: '',
    badge: '',
    colors: [],
    sizes: [],
    variantMode: '',
    colorVariants: [],
    sizeVariants: [],
    image: '',
    images: [],
    description: '',
    hasExpiryDate: false,
    expiryDate: '',
    seoTitle: '',
    seoDescription: '',
    faqs: []
  };

  const [formData, setFormData] = useState(initialForm);
  const [modalDeptTab, setModalDeptTab] = useState('Cosmetics'); // 'Cosmetics' | 'Appliances' | 'Fashion' | 'all'
  const [newImageUrl, setNewImageUrl] = useState('');
  const [colorInput, setColorInput] = useState('');
  const [sizeInput, setSizeInput] = useState('');

  // Export all or filtered products to CSV
  const exportProductsToCSV = (productList = products, filenameSuffix = 'catalog') => {
    const headers = [
      'id',
      'barcode',
      'name',
      'category',
      'brand',
      'price',
      'oldPrice',
      'stockQty',
      'inStock',
      'fabric',
      'badge',
      'rating',
      'reviews',
      'colors',
      'sizes',
      'image',
      'images',
      'description'
    ];

    const escapeCSV = (val) => {
      if (val === null || val === undefined) return '""';
      const str = String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return `"${str}"`;
    };

    const rows = productList.map((p) => {
      const pImages = Array.isArray(p.images) ? p.images.join(' | ') : (p.image || '');
      const pColors = Array.isArray(p.colors) ? p.colors.join(' | ') : (p.colors || '');
      const pSizes = Array.isArray(p.sizes) ? p.sizes.join(' | ') : (p.sizes || '');
      const pBarcode = p.barcode || `HAVEITALL-${String(p.id).padStart(6, '0')}`;

      return [
        escapeCSV(p.id),
        escapeCSV(pBarcode),
        escapeCSV(p.name),
        escapeCSV(p.category || ''),
        escapeCSV(p.brand || ''),
        escapeCSV(p.price || 0),
        escapeCSV(p.oldPrice || ''),
        escapeCSV(p.stockQty !== undefined ? p.stockQty : 10),
        escapeCSV(p.inStock !== false ? 'true' : 'false'),
        escapeCSV(p.fabric || ''),
        escapeCSV(p.badge || ''),
        escapeCSV(p.rating || 5.0),
        escapeCSV(p.reviews || 0),
        escapeCSV(pColors),
        escapeCSV(pSizes),
        escapeCSV(p.image || ''),
        escapeCSV(pImages),
        escapeCSV(p.description || '')
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStr = new Date().toISOString().split('T')[0];
    link.setAttribute('href', url);
    link.setAttribute('download', `haveitall_products_${filenameSuffix}_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    if (showToast) showToast(`Exported ${productList.length} products to CSV!`);
  };

  // Export to JSON
  const exportProductsToJSON = (productList = products) => {
    const jsonContent = JSON.stringify(productList, null, 2);
    const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStr = new Date().toISOString().split('T')[0];
    link.setAttribute('href', url);
    link.setAttribute('download', `haveitall_products_catalog_${dateStr}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    if (showToast) showToast(`Exported ${productList.length} products to JSON!`);
  };

  // Download Sample CSV Template
  const downloadSampleCSVTemplate = () => {
    const headers = [
      'name',
      'barcode',
      'category',
      'brand',
      'price',
      'oldPrice',
      'stockQty',
      'inStock',
      'fabric',
      'badge',
      'colors',
      'sizes',
      'image',
      'images',
      'description'
    ];

    const content = '\uFEFF' + headers.join(',') + '\r\n';
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'haveitall_bulk_product_upload_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    if (showToast) showToast('Product template downloaded!');
  };

  // Robust CSV parser
  const parseCSVText = (text) => {
    const lines = [];
    let currentRow = [];
    let currentVal = '';
    let inQuotes = false;

    // Clean BOM if present
    const cleanText = text.replace(/^\uFEFF/, '');

    for (let i = 0; i < cleanText.length; i++) {
      const char = cleanText[i];
      const nextChar = cleanText[i + 1];

      if (char === '"') {
        if (inQuotes && nextChar === '"') {
          currentVal += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        currentRow.push(currentVal.trim());
        currentVal = '';
      } else if ((char === '\r' || char === '\n') && !inQuotes) {
        if (char === '\r' && nextChar === '\n') i++;
        currentRow.push(currentVal.trim());
        if (currentRow.some((col) => col.length > 0)) {
          lines.push(currentRow);
        }
        currentRow = [];
        currentVal = '';
      } else {
        currentVal += char;
      }
    }

    if (currentVal || currentRow.length > 0) {
      currentRow.push(currentVal.trim());
      if (currentRow.some((col) => col.length > 0)) {
        lines.push(currentRow);
      }
    }

    if (lines.length < 2) {
      throw new Error('CSV must have a header row and at least one product row.');
    }

    const rawHeaders = lines[0].map((h) => h.replace(/^["']|["']$/g, '').toLowerCase().trim());

    const items = [];
    for (let r = 1; r < lines.length; r++) {
      const row = lines[r];
      const item = {};
      rawHeaders.forEach((header, idx) => {
        const val = row[idx] !== undefined ? row[idx].replace(/^["']|["']$/g, '').trim() : '';
        item[header] = val;
      });

      if (item.name && (item.price !== undefined && item.price !== '')) {
        const rawImages = item.images || item.image || '';
        const imagesArr = rawImages.split(/[|,]/).map((s) => s.trim()).filter(Boolean);
        const mainImg = item.image || imagesArr[0] || '';
        const colorsArr = (item.colors || '').split(/[|,]/).map((s) => s.trim()).filter(Boolean);
        const sizesArr = (item.sizes || '').split(/[|,]/).map((s) => s.trim()).filter(Boolean);

        items.push({
          id: item.id ? String(item.id) : `prod-${Date.now()}-${r}`,
          name: item.name,
          barcode: item.barcode || `HAVEITALL-${Date.now().toString().slice(-6)}`,
          category: item.category || (categories[0]?.name || ''),
          brand: item.brand || (brands[0]?.name || ''),
          price: Number(item.price) || 0,
          oldPrice: item.oldprice || item.old_price ? Number(item.oldprice || item.old_price) : undefined,
          stockQty: item.stockqty || item.stock ? Number(item.stockqty || item.stock) : 0,
          inStock: item.instock !== 'false' && item.instock !== false,
          fabric: item.fabric || '',
          badge: item.badge || '',
          rating: Number(item.rating || 5.0),
          reviews: Number(item.reviews || 0),
          colors: colorsArr,
          sizes: sizesArr,
          image: mainImg,
          images: imagesArr.length > 0 ? imagesArr : (mainImg ? [mainImg] : []),
          description: item.description || ''
        });
      }
    }

    return items;
  };

  // Handle file selection for bulk upload
  const handleBulkFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setBulkFile(file);
    setBulkUploadError('');
    setParsedBulkProducts([]);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result;
        if (typeof content !== 'string') return;

        if (file.name.endsWith('.json')) {
          const parsed = JSON.parse(content);
          if (!Array.isArray(parsed)) {
            throw new Error('JSON file must contain an array of product objects.');
          }
          const formatted = parsed.map((item, idx) => ({
            id: item.id ? String(item.id) : `prod-${Date.now()}-${idx}`,
            name: item.name || 'Untitled Product',
            barcode: item.barcode || `HAVEITALL-${Date.now().toString().slice(-6)}`,
            category: item.category || (categories[0]?.name || 'Skincare'),
            brand: item.brand || (brands[0]?.name || 'HAVEITALL'),
            price: Number(item.price) || 0,
            oldPrice: item.oldPrice ? Number(item.oldPrice) : undefined,
            stockQty: item.stockQty !== undefined ? Number(item.stockQty) : 10,
            inStock: item.inStock !== false,
            fabric: item.fabric || '',
            badge: item.badge || '',
            rating: Number(item.rating || 5.0),
            reviews: Number(item.reviews || 0),
            colors: Array.isArray(item.colors) ? item.colors : [],
            sizes: Array.isArray(item.sizes) ? item.sizes : [],
            image: item.image || (Array.isArray(item.images) && item.images[0]) || '',
            images: Array.isArray(item.images) && item.images.length > 0 ? item.images : (item.image ? [item.image] : []),
            description: item.description || ''
          }));
          setParsedBulkProducts(formatted);
        } else {
          // Assume CSV
          const parsed = parseCSVText(content);
          if (parsed.length === 0) {
            throw new Error('No valid products found in CSV. Please verify column headers and values.');
          }
          setParsedBulkProducts(parsed);
        }
      } catch (err) {
        setBulkUploadError(err.message || 'Failed to parse file. Please verify CSV/JSON formatting.');
      }
    };

    reader.readAsText(file);
  };

  // Execute Bulk Import
  const handleExecuteBulkImport = () => {
    if (parsedBulkProducts.length === 0) {
      if (showToast) showToast('No valid products to import.', 'error');
      return;
    }

    if (bulkAddProducts) {
      bulkAddProducts(parsedBulkProducts, bulkImportMode === 'replace');
    }
    setIsBulkUploadModalOpen(false);
    setBulkFile(null);
    setParsedBulkProducts([]);
  };

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setFormData({
      ...initialForm,
      category: 'Sunscreens',
      subCategories: ['Sunscreens'],
      subCategory: 'Sunscreens',
      barcode: `HAVEITALL-${Date.now().toString().slice(-6)}`
    });
    setModalDeptTab('Cosmetics');
    setNewImageUrl('');
    setColorInput('');
    setSizeInput('');
    setIsBrandDropdownOpen(false);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (p) => {
    setEditingProduct(p);
    const pImages = (p.images && p.images.length > 0)
      ? [...p.images]
      : (p.image ? [p.image] : []);
    const rawColors = Array.isArray(p.colors) && p.colors.length > 0
      ? [...p.colors]
      : (p.colors ? String(p.colors).split(/[|,]/).map(s => s.trim()).filter(Boolean) : []);
    const pColors = rawColors.filter(c => !isGenericColor(c));

    const rawSizes = Array.isArray(p.sizes) && p.sizes.length > 0
      ? [...p.sizes]
      : (p.sizes ? String(p.sizes).split(/[|,]/).map(s => s.trim()).filter(Boolean) : []);
    const pSizes = rawSizes.filter(s => !isGenericSize(s));

    const existingColorVariants = Array.isArray(p.colorVariants) && p.colorVariants.length > 0
      ? p.colorVariants
      : pColors.map(c => ({
          name: c,
          hex: resolveShadeHex(c),
          finish: p.formulation || p.fabric || '',
          price: '',
          oldPrice: '',
          badge: ''
        }));

    const existingSizeVariants = Array.isArray(p.sizeVariants) && p.sizeVariants.length > 0
      ? p.sizeVariants
      : pSizes.map(s => ({
          label: s,
          price: '',
          oldPrice: '',
          badge: ''
        }));

    const inferredMode = p.variantMode
      || (pColors.length > 0 && pSizes.length > 0
        ? 'both'
        : pColors.length > 0
          ? 'color'
          : pSizes.length > 0
            ? 'size'
            : '');

    // Derive or load existing ticked types
    let initialTicked = [];
    if (Array.isArray(p.subCategories) && p.subCategories.length > 0) {
      initialTicked = [...p.subCategories];
    } else {
      const allTypes = [
        ...DEPARTMENT_SUBCATEGORIES.Cosmetics.map(s => s.name),
        ...DEPARTMENT_SUBCATEGORIES.Fashion.map(s => s.name),
        ...DEPARTMENT_SUBCATEGORIES.Appliances.map(s => s.name)
      ];
      initialTicked = allTypes.filter(t => matchesSubcategory(p, t));
      if (initialTicked.length === 0 && p.category) {
        initialTicked = [p.category];
      }
    }

    if (initialTicked.length > 0) {
      const first = initialTicked[0];
      if (DEPARTMENT_SUBCATEGORIES.Fashion.some(s => s.name === first)) {
        setModalDeptTab('Fashion');
      } else if (DEPARTMENT_SUBCATEGORIES.Appliances.some(s => s.name === first)) {
        setModalDeptTab('Appliances');
      } else {
        setModalDeptTab('Cosmetics');
      }
    } else {
      setModalDeptTab('Cosmetics');
    }

    setFormData({
      name: p.name,
      category: p.category || (initialTicked[0] || 'Sunscreens'),
      subCategories: initialTicked,
      subCategory: p.subCategory || initialTicked[0] || '',
      brand: p.brand || (brands[0]?.name || 'HAVEITALL Select'),
      barcode: p.barcode || `HAVEITALL-${String(p.id).padStart(6, '0')}`,
      price: p.price,
      oldPrice: p.oldPrice || '',
      fabric: p.fabric || '',
      stockQty: p.stockQty || '10',
      badge: p.badge || '',
      colors: pColors,
      sizes: pSizes,
      variantMode: inferredMode,
      colorVariants: existingColorVariants,
      sizeVariants: existingSizeVariants,
      image: p.image || (pImages[0] || ''),
      images: pImages.length > 0 ? pImages : (p.image ? [p.image] : []),
      description: p.description || '',
      hasExpiryDate: Boolean(p.hasExpiryDate || p.expiryDate),
      expiryDate: p.expiryDate || '',
      seoTitle: p.seoTitle || '',
      seoDescription: p.seoDescription || '',
      faqs: Array.isArray(p.faqs) ? p.faqs : []
    });
    setNewImageUrl('');
    setColorInput('');
    setSizeInput('');
    setIsBrandDropdownOpen(false);
    setIsModalOpen(true);
  };

  const toggleProductType = (typeName) => {
    setFormData(prev => {
      const current = Array.isArray(prev.subCategories) ? [...prev.subCategories] : [];
      const exists = current.includes(typeName);
      let next;
      if (exists) {
        next = current.filter(t => t !== typeName);
      } else {
        next = [...current, typeName];
      }
      return {
        ...prev,
        subCategories: next,
        subCategory: next[0] || '',
        category: next[0] || prev.category || 'Sunscreens'
      };
    });
  };

  // Color Handlers (with swatch hex, finish, variant price & badge)
  const handleAddColor = () => {
    if (!colorInput.trim()) return;
    const parts = colorInput.split(/[|,]/).map(s => s.trim()).filter(Boolean);
    setFormData(prev => {
      const existing = prev.colors || [];
      const existingVars = prev.colorVariants || [];
      const newColors = [...existing];
      const newVars = [...existingVars];
      parts.forEach(p => {
        if (!newColors.includes(p)) {
          newColors.push(p);
          newVars.push({
            name: p,
            hex: resolveShadeHex(p),
            finish: prev.fabric || 'Matte',
            price: '',
            oldPrice: '',
            badge: ''
          });
        }
      });
      return {
        ...prev,
        colors: newColors,
        colorVariants: newVars,
        variantMode: prev.variantMode === 'size' ? 'both' : (prev.variantMode || 'color')
      };
    });
    setColorInput('');
  };

  const handleRemoveColor = (indexToRemove) => {
    setFormData(prev => {
      const removedName = (prev.colors || [])[indexToRemove];
      return {
        ...prev,
        colors: (prev.colors || []).filter((_, idx) => idx !== indexToRemove),
        colorVariants: (prev.colorVariants || []).filter(v => v.name !== removedName)
      };
    });
  };

  const handleAddPresetColor = (preset) => {
    setFormData(prev => {
      const existing = prev.colors || [];
      if (existing.includes(preset)) return prev;
      return {
        ...prev,
        colors: [...existing, preset],
        colorVariants: [
          ...(prev.colorVariants || []),
          { name: preset, hex: resolveShadeHex(preset), finish: prev.fabric || 'Matte', price: '', oldPrice: '', badge: '' }
        ],
        variantMode: prev.variantMode === 'size' ? 'both' : (prev.variantMode || 'color')
      };
    });
  };

  const handleUpdateColorVariant = (name, field, value) => {
    setFormData(prev => ({
      ...prev,
      colorVariants: (prev.colorVariants || []).map(v =>
        v.name === name ? { ...v, [field]: value } : v
      )
    }));
  };

  // Size Handlers (with per-size price, oldPrice & badge)
  const handleAddSize = () => {
    if (!sizeInput.trim()) return;
    const parts = sizeInput.split(/[|,]/).map(s => s.trim()).filter(Boolean);
    setFormData(prev => {
      const existing = prev.sizes || [];
      const existingVars = prev.sizeVariants || [];
      const newSizes = [...existing];
      const newVars = [...existingVars];
      parts.forEach(p => {
        if (!newSizes.includes(p)) {
          newSizes.push(p);
          newVars.push({ label: p, price: '', oldPrice: '', badge: '' });
        }
      });
      return {
        ...prev,
        sizes: newSizes,
        sizeVariants: newVars,
        variantMode: prev.variantMode === 'color' ? 'both' : (prev.variantMode || 'size')
      };
    });
    setSizeInput('');
  };

  const handleRemoveSize = (indexToRemove) => {
    setFormData(prev => {
      const removedLabel = (prev.sizes || [])[indexToRemove];
      return {
        ...prev,
        sizes: (prev.sizes || []).filter((_, idx) => idx !== indexToRemove),
        sizeVariants: (prev.sizeVariants || []).filter(v => v.label !== removedLabel)
      };
    });
  };

  const handleAddPresetSize = (preset) => {
    setFormData(prev => {
      const existing = prev.sizes || [];
      if (existing.includes(preset)) return prev;
      return {
        ...prev,
        sizes: [...existing, preset],
        sizeVariants: [
          ...(prev.sizeVariants || []),
          { label: preset, price: '', oldPrice: '', badge: '' }
        ],
        variantMode: prev.variantMode === 'color' ? 'both' : (prev.variantMode || 'size')
      };
    });
  };

  const handleUpdateSizeVariant = (label, field, value) => {
    setFormData(prev => ({
      ...prev,
      sizeVariants: (prev.sizeVariants || []).map(v =>
        v.label === label ? { ...v, [field]: value } : v
      )
    }));
  };

  const handleAddImage = () => {
    if (!newImageUrl.trim()) return;
    const updated = [...(formData.images || []), newImageUrl.trim()];
    setFormData({
      ...formData,
      image: updated[0],
      images: updated
    });
    setNewImageUrl('');
  };

  const handleRemoveImage = (indexToRemove) => {
    const updated = (formData.images || []).filter((_, idx) => idx !== indexToRemove);
    setFormData({
      ...formData,
      image: updated[0] || '',
      images: updated
    });
  };

  const handleImageUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsProcessingImages(true);
    showToast(`Optimizing ${files.length} 4K Ultra-HD photo(s)...`);

    try {
      const processedImages = await processImagesFor4K(files, {
        folder: 'products',
        slug: formData?.name || '',
        maxFileSizeMB: 10
      });

      if (processedImages.length > 0) {
        setFormData(prev => {
          const updated = [...(prev.images || []), ...processedImages];
          return {
            ...prev,
            image: prev.image || updated[0],
            images: updated
          };
        });
        showToast(`${processedImages.length} 4K photo(s) processed and added to gallery!`);
      }
    } catch (err) {
      console.error('Error processing 4K images:', err);
      showToast('Error processing 4K image: ' + err.message, 'error');
    } finally {
      setIsProcessingImages(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!formData.name || !formData.price) return;

    const validImages = (formData.images && formData.images.length > 0)
      ? formData.images
      : [formData.image].filter(Boolean);

    const primaryImage = validImages[0] || formData.image || '';

    const activeMode = formData.variantMode || '';
    const cleanedColors = (formData.colors || []).filter(c => !isGenericColor(c));
    const cleanedSizes = (formData.sizes || []).filter(s => !isGenericSize(s));

    const finalColors = (activeMode === 'size' || activeMode === 'none') ? [] : cleanedColors;
    const finalSizes = (activeMode === 'color' || activeMode === 'none') ? [] : cleanedSizes;

    const finalColorVariants = finalColors.length > 0
      ? (formData.colorVariants || []).filter(v => finalColors.includes(v.name)).map(v => ({
          ...v,
          price: v.price ? Number(v.price) : undefined,
          oldPrice: v.oldPrice ? Number(v.oldPrice) : undefined
        }))
      : [];

    const finalSizeVariants = finalSizes.length > 0
      ? (formData.sizeVariants || []).filter(v => finalSizes.includes(v.label)).map(v => ({
          ...v,
          price: v.price ? Number(v.price) : undefined,
          oldPrice: v.oldPrice ? Number(v.oldPrice) : undefined
        }))
      : [];

    const finalHasExpiryDate = Boolean(formData.hasExpiryDate && formData.expiryDate);
    const finalExpiryDate = finalHasExpiryDate ? formData.expiryDate : '';

    const finalSubCategories = Array.isArray(formData.subCategories) && formData.subCategories.length > 0
      ? formData.subCategories
      : [formData.category || 'Sunscreens'];
    const finalCategory = finalSubCategories[0] || formData.category || 'Sunscreens';

    const autoSeoTitle = formData.seoTitle && formData.seoTitle.trim()
      ? formData.seoTitle.trim()
      : `${formData.name} | Buy Online in Sri Lanka | HaveItAll.lk`;
    const shortDesc = (formData.description || '').replace(/\s+/g, ' ').slice(0, 160).trim() || `${formData.name} available at HaveItAll.lk`;
    const priceStr = Number(formData.price || 0).toLocaleString('en-LK');
    const brandStr = formData.brand || 'HaveItAll';
    const autoSeoDescription = formData.seoDescription && formData.seoDescription.trim()
      ? formData.seoDescription.trim()
      : `${shortDesc} - Rs. ${priceStr}. 100% Authentic ${brandStr} with Islandwide Cash on Delivery in Sri Lanka at HaveItAll.lk.`;

    if (editingProduct) {
      updateProduct(editingProduct.id, {
        ...formData,
        category: finalCategory,
        subCategory: finalCategory,
        subCategories: finalSubCategories,
        colors: finalColors,
        sizes: finalSizes,
        variantMode: activeMode,
        colorVariants: finalColorVariants,
        sizeVariants: finalSizeVariants,
        image: primaryImage,
        images: validImages,
        price: Number(formData.price),
        oldPrice: formData.oldPrice ? Number(formData.oldPrice) : undefined,
        stockQty: Number(formData.stockQty),
        hasExpiryDate: finalHasExpiryDate,
        expiryDate: finalExpiryDate,
        seoTitle: autoSeoTitle,
        seoDescription: autoSeoDescription
      });
    } else {
      addProduct({
        ...formData,
        category: finalCategory,
        subCategory: finalCategory,
        subCategories: finalSubCategories,
        colors: finalColors,
        sizes: finalSizes,
        variantMode: activeMode,
        colorVariants: finalColorVariants,
        sizeVariants: finalSizeVariants,
        image: primaryImage,
        images: validImages,
        price: Number(formData.price),
        oldPrice: formData.oldPrice ? Number(formData.oldPrice) : undefined,
        stockQty: Number(formData.stockQty),
        hasExpiryDate: finalHasExpiryDate,
        expiryDate: finalExpiryDate,
        seoTitle: autoSeoTitle,
        seoDescription: autoSeoDescription
      });
    }

    setIsModalOpen(false);
  };

  const predefinedCategoryNames = useMemo(() => {
    const names = new Set();
    Object.values(DEPARTMENT_SUBCATEGORIES).forEach(list => {
      list.forEach(item => names.add(item.name.toLowerCase()));
    });
    return names;
  }, []);

  const customCategories = useMemo(() => {
    return (categories || []).filter(c => c && c.name && !predefinedCategoryNames.has(c.name.toLowerCase()));
  }, [categories, predefinedCategoryNames]);

  const filtered = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.brand && p.brand.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesCat = selectedCategory === 'All' || p.category === selectedCategory || matchesSubcategory(p, selectedCategory);
    const matchesBrand = selectedBrand === 'All' || p.brand === selectedBrand;
    return matchesSearch && matchesCat && matchesBrand;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-slate-900">
              Products & Inventory
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-100 text-cyan-800 text-xs font-bold">
              {products.length} Products
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Manage your store's skincare, cosmetics, lifestyle products, barcodes, and stock levels.
          </p>
        </div>

        {/* Action Buttons: Bulk Download Details, Bulk Upload, Add Product */}
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          {/* Bulk Product Details Download Dropdown */}
          <div className="relative" ref={exportDropdownRef}>
            <button
              type="button"
              onClick={() => setIsExportDropdownOpen(!isExportDropdownOpen)}
              className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold text-xs shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
              title="Download Product Details (CSV/JSON)"
            >
              <Download className="w-4 h-4 text-cyan-600" />
              <span>Download Details</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {isExportDropdownOpen && (
              <div className="absolute right-0 mt-1.5 w-64 bg-white rounded-2xl border border-slate-200 shadow-xl p-2 z-30 space-y-1 animate-in fade-in duration-100">
                <button
                  type="button"
                  onClick={() => {
                    exportProductsToCSV(products, 'full_catalog');
                    setIsExportDropdownOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left rounded-xl hover:bg-cyan-50 text-xs text-slate-700 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900">Download All Products (CSV)</div>
                    <div className="text-[10px] text-slate-400">All {products.length} products with full specs & barcodes</div>
                  </div>
                </button>

                {filtered.length !== products.length && (
                  <button
                    type="button"
                    onClick={() => {
                      exportProductsToCSV(filtered, 'filtered');
                      setIsExportDropdownOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left rounded-xl hover:bg-cyan-50 text-xs text-slate-700 flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-teal-600 shrink-0" />
                    <div>
                      <div className="font-bold text-slate-900">Download Filtered (CSV)</div>
                      <div className="text-[10px] text-slate-400">{filtered.length} currently searched / filtered items</div>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    exportProductsToJSON(products);
                    setIsExportDropdownOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left rounded-xl hover:bg-slate-50 text-xs text-slate-700 flex items-center gap-2.5 transition-colors cursor-pointer border-t border-slate-100 mt-1 pt-1.5"
                >
                  <FileText className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900">Download Catalog (JSON)</div>
                    <div className="text-[10px] text-slate-400">Complete JSON database export</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    downloadSampleCSVTemplate();
                    setIsExportDropdownOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left rounded-xl hover:bg-slate-50 text-xs text-slate-700 flex items-center gap-2.5 transition-colors cursor-pointer border-t border-slate-100 mt-1 pt-1.5"
                >
                  <Download className="w-4 h-4 text-indigo-600 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900">Download CSV Template</div>
                    <div className="text-[10px] text-slate-400">CSV template with column headers</div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Bulk Product Upload Button */}
          <button
            type="button"
            onClick={() => {
              setBulkFile(null);
              setParsedBulkProducts([]);
              setBulkUploadError('');
              setIsBulkUploadModalOpen(true);
            }}
            className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold text-xs shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Bulk Upload Products (CSV / JSON)"
          >
            <Upload className="w-4 h-4 text-emerald-600" />
            <span>Bulk Upload</span>
          </button>

          {/* Add Single Product */}
          <button
            type="button"
            onClick={handleOpenAdd}
            className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs shadow-md transition-colors flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Product</span>
          </button>
        </div>
      </div>

      {/* Bulk Inventory Operations Banner Card */}
      <div className="bg-gradient-to-r from-cyan-900 via-slate-900 to-teal-950 rounded-2xl p-4 sm:p-5 text-white shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-white/10 text-cyan-300 border border-white/10 shrink-0">
            <Package className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-heading font-bold text-sm sm:text-base text-white">
                Bulk Inventory Management
              </span>
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/30">
                CSV & JSON Powered
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Instantly import hundreds of products with barcodes & image galleries, or export full catalog specs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <button
            type="button"
            onClick={downloadSampleCSVTemplate}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-cyan-300" />
            <span>CSV Template</span>
          </button>
          <button
            type="button"
            onClick={() => exportProductsToCSV(products, 'catalog')}
            className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export Catalog (CSV)</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search by product name..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500">Category:</label>
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-none"
            >
              <option value="All">All Categories</option>
              <optgroup label="💄 Cosmetics">
                {DEPARTMENT_SUBCATEGORIES.Cosmetics.map(sub => (
                  <option key={sub.name} value={sub.name}>{sub.icon} {sub.name}</option>
                ))}
              </optgroup>
              <optgroup label="👗 Fashion">
                {DEPARTMENT_SUBCATEGORIES.Fashion.map(sub => (
                  <option key={sub.name} value={sub.name}>{sub.icon} {sub.name}</option>
                ))}
              </optgroup>
              <optgroup label="⚡ Appliances">
                {DEPARTMENT_SUBCATEGORIES.Appliances.map(sub => (
                  <option key={sub.name} value={sub.name}>{sub.icon} {sub.name}</option>
                ))}
              </optgroup>
              {customCategories.length > 0 && (
                <optgroup label="📦 Other Categories">
                  {customCategories.map(c => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500">Brand:</label>
            <select
              value={selectedBrand}
              onChange={e => setSelectedBrand(e.target.value)}
              className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-none"
            >
              <option value="All">All Brands</option>
              {brands.map(b => (
                <option key={b.id} value={b.name}>{b.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-100">
                <th className="py-3.5 px-4">Item</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4">Formula / Type</th>
                <th className="py-3.5 px-4">Price</th>
                <th className="py-3.5 px-4">Stock</th>
                <th className="py-3.5 px-4">Views</th>
                <th className="py-3.5 px-4">Badge</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-600">
              {filtered.map(p => (
                <tr key={p.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={p.image}
                        alt=""
                        className="w-12 h-14 object-cover rounded-lg shrink-0 shadow-2xs"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate max-w-xs">{p.name}</p>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className="text-[11px] text-slate-400">ID: {p.id}</span>
                          <span className="text-[10px] font-mono text-cyan-800 bg-cyan-50 px-1.5 py-0.2 rounded border border-cyan-100">
                            {p.barcode || `HAVEITALL-${String(p.id).padStart(6, '0')}`}
                          </span>
                          {Boolean(p.hasExpiryDate && p.expiryDate) && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                              <Calendar className="w-2.5 h-2.5 text-amber-600" />
                              <span>Exp: {p.expiryDate}</span>
                            </span>
                          )}
                        </div>
                        {p.brand && (
                          <div className="mt-1">
                            {(() => {
                              const bObj = brands.find(b => b.name.toLowerCase() === p.brand.toLowerCase());
                              return (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                                  {bObj?.logo ? (
                                    <img src={bObj.logo} alt="" className="w-3 h-3 rounded-full object-cover shrink-0" />
                                  ) : (
                                    <Award className="w-2.5 h-2.5 text-cyan-600" />
                                  )}
                                  <span>{p.brand}</span>
                                </span>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex flex-wrap gap-1 max-w-[200px]">
                      {Array.isArray(p.subCategories) && p.subCategories.length > 0 ? (
                        p.subCategories.map((t) => (
                          <span
                            key={t}
                            className="inline-block bg-slate-100 text-slate-800 font-semibold px-2 py-0.5 rounded-full text-[10px] border border-slate-200"
                          >
                            {t}
                          </span>
                        ))
                      ) : (
                        <span className="font-semibold text-slate-800">{p.category}</span>
                      )}
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px]">
                      {p.fabric || 'N/A'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-bold text-slate-900">{formatPrice(p.price)}</p>
                    {p.oldPrice && (
                      <p className="text-[10px] text-slate-400 line-through">{formatPrice(p.oldPrice)}</p>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      p.inStock ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                    }`}>
                      {p.inStock ? `${p.stockQty || 10} in stock` : 'Out of stock'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-100 text-[10px] font-bold">
                      <Eye className="w-3 h-3 text-cyan-600" />
                      <span>{Number(p.views || 0).toLocaleString()}</span>
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    {p.badge ? (
                      <span className="bg-cyan-50 text-cyan-800 px-2 py-0.5 rounded text-[10px] font-bold">
                        {p.badge}
                      </span>
                    ) : (
                      <span className="text-slate-300">-</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Link
                        to={`/admin/product-analytics?productId=${encodeURIComponent(p.id)}`}
                        className="p-1.5 text-slate-400 hover:text-emerald-700 rounded-lg hover:bg-emerald-50 transition-colors"
                        title="View Customer Orders & Views"
                      >
                        <BarChart2 className="w-4 h-4" />
                      </Link>
                      <Link
                        to={`/admin/coupons?productId=${encodeURIComponent(p.id)}`}
                        className="p-1.5 text-slate-400 hover:text-purple-700 rounded-lg hover:bg-purple-50 transition-colors"
                        title="Create Coupon for this Product"
                      >
                        <Ticket className="w-4 h-4" />
                      </Link>
                      <button
                        onClick={() => handleOpenEdit(p)}
                        className="p-1.5 text-slate-400 hover:text-cyan-700 rounded-lg hover:bg-cyan-50 transition-colors"
                        title="Edit Product"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (window.confirm(`Are you sure you want to delete "${p.name}"?`)) {
                            deleteProduct(p.id);
                          }
                        }}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                        title="Delete Product"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-heading text-lg font-bold text-slate-900">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Product Title *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Vitamin C Face Serum"
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Brand / Studio with Auto-Suggest and Scroll Dropdown */}
                <div className="relative" ref={brandDropdownRef}>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Brand / Studio *
                    </label>
                    <Link
                      to="/admin/brands"
                      target="_blank"
                      className="text-[10px] text-cyan-600 hover:text-cyan-700 font-medium flex items-center gap-0.5 hover:underline"
                    >
                      <span>Manage</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </Link>
                  </div>

                  <div className="relative flex items-center">
                    {/* Brand Logo / Icon Indicator */}
                    <div className="absolute left-2.5 flex items-center justify-center w-6 h-6 rounded-md bg-slate-100 border border-slate-200 overflow-hidden pointer-events-none">
                      {(() => {
                        const matched = brands.find(b => b.name.toLowerCase() === (formData.brand || '').trim().toLowerCase());
                        if (matched?.logo) {
                          return <img src={matched.logo} alt="" className="w-full h-full object-cover" />;
                        }
                        return <Award className="w-3.5 h-3.5 text-cyan-700" />;
                      })()}
                    </div>

                    <input
                      type="text"
                      required
                      value={formData.brand}
                      onFocus={() => setIsBrandDropdownOpen(true)}
                      onChange={e => {
                        setFormData({ ...formData, brand: e.target.value });
                        setIsBrandDropdownOpen(true);
                      }}
                      placeholder="Type or scroll brand..."
                      className="w-full pl-10 pr-8 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 bg-white"
                    />

                    <button
                      type="button"
                      onClick={() => setIsBrandDropdownOpen(!isBrandDropdownOpen)}
                      className="absolute right-1.5 p-1 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
                      title="Show brand options"
                    >
                      <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isBrandDropdownOpen ? 'rotate-180 text-cyan-600' : ''}`} />
                    </button>
                  </div>

                  {/* Auto-Suggest Scrollable Brand Dropdown */}
                  {isBrandDropdownOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 overflow-hidden animate-in fade-in duration-150">
                      <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                        <span>Brands ({brands.length})</span>
                        <span className="text-[10px] text-cyan-600 font-normal">Scroll to pick</span>
                      </div>

                      <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                        {(() => {
                          const query = (formData.brand || '').trim().toLowerCase();
                          const matches = brands.filter(b =>
                            b.name.toLowerCase().includes(query) ||
                            (b.origin && b.origin.toLowerCase().includes(query))
                          );

                          if (matches.length === 0) {
                            return (
                              <div className="p-3 text-center space-y-1.5">
                                <p className="text-xs text-slate-500">No registered brand for "{formData.brand}"</p>
                                <button
                                  type="button"
                                  onClick={() => setIsBrandDropdownOpen(false)}
                                  className="px-2.5 py-1 text-[11px] font-semibold bg-cyan-50 text-cyan-700 rounded-lg hover:bg-cyan-100"
                                >
                                  Keep custom brand: "{formData.brand}"
                                </button>
                              </div>
                            );
                          }

                          return matches.map(b => {
                            const isSelected = formData.brand.trim().toLowerCase() === b.name.toLowerCase();
                            return (
                              <button
                                type="button"
                                key={b.id}
                                onClick={() => {
                                  setFormData({ ...formData, brand: b.name });
                                  setIsBrandDropdownOpen(false);
                                }}
                                className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2.5 transition-colors ${
                                  isSelected ? 'bg-cyan-50 text-cyan-900 font-semibold' : 'hover:bg-slate-50 text-slate-700'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                                    {b.logo ? (
                                      <img src={b.logo} alt={b.name} className="w-full h-full object-cover" />
                                    ) : (
                                      <span className="text-[10px] font-bold text-cyan-700">{b.name.slice(0, 2).toUpperCase()}</span>
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold truncate leading-tight">{b.name}</p>
                                    {b.origin && (
                                      <p className="text-[10px] text-slate-400 truncate">{b.origin}</p>
                                    )}
                                  </div>
                                </div>

                                {isSelected && (
                                  <Check className="w-4 h-4 text-cyan-600 shrink-0" />
                                )}
                              </button>
                            );
                          });
                        })()}
                      </div>
                    </div>
                  )}

                  {/* Horizontal Scroll Quick-Pick Brand Bar */}
                  <div className="mt-1.5">
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 scrollbar-thin">
                      {brands.map(b => {
                        const isSelected = formData.brand.trim().toLowerCase() === b.name.toLowerCase();
                        return (
                          <button
                            type="button"
                            key={b.id}
                            onClick={() => {
                              setFormData({ ...formData, brand: b.name });
                              setIsBrandDropdownOpen(false);
                            }}
                            className={`shrink-0 text-[10px] px-2 py-0.5 rounded-lg border flex items-center gap-1.5 transition-all ${
                              isSelected
                                ? 'bg-cyan-600 text-white border-cyan-600 font-bold shadow-xs'
                                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <div className="w-3.5 h-3.5 rounded-full overflow-hidden shrink-0 bg-slate-200">
                              {b.logo && <img src={b.logo} alt="" className="w-full h-full object-cover" />}
                            </div>
                            <span className="whitespace-nowrap">{b.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Primary Category</label>
                    <span className="text-[10px] text-slate-400 font-medium">Auto-synced</span>
                  </div>
                  <select
                    value={formData.category}
                    onChange={e => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 bg-white"
                  >
                    <optgroup label="💄 Cosmetics">
                      {DEPARTMENT_SUBCATEGORIES.Cosmetics.map(sub => (
                        <option key={sub.name} value={sub.name}>{sub.icon} {sub.name}</option>
                      ))}
                    </optgroup>
                    <optgroup label="👗 Fashion">
                      {DEPARTMENT_SUBCATEGORIES.Fashion.map(sub => (
                        <option key={sub.name} value={sub.name}>{sub.icon} {sub.name}</option>
                      ))}
                    </optgroup>
                    <optgroup label="⚡ Appliances">
                      {DEPARTMENT_SUBCATEGORIES.Appliances.map(sub => (
                        <option key={sub.name} value={sub.name}>{sub.icon} {sub.name}</option>
                      ))}
                    </optgroup>
                    {customCategories.length > 0 && (
                      <optgroup label="📦 Other Categories">
                        {customCategories.map(c => (
                          <option key={c.id} value={c.name}>{c.name}</option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>

              {/* Tickable Product Type Section: Cosmatics, Appliances, Fashion */}
              <div className="space-y-3 p-4 bg-slate-50/90 rounded-2xl border border-slate-200/90">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <label className="block text-xs font-bold text-slate-900">
                        Product Type & Subcategory (Tickable)
                      </label>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-100 text-cyan-800">
                        Multi-Tick Available
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Tick one or more product types to display in Cosmetics, Appliances, or Fashion pages.
                    </p>
                  </div>

                  {/* Department Switcher Tabs */}
                  <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200/90 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => setModalDeptTab('Cosmetics')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                        modalDeptTab === 'Cosmetics'
                          ? 'bg-rose-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-rose-600 hover:bg-rose-50/60'
                      }`}
                    >
                      <span>💄 Cosmetics</span>
                      <span className="text-[10px] opacity-80">({DEPARTMENT_SUBCATEGORIES.Cosmetics.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalDeptTab('Appliances')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                        modalDeptTab === 'Appliances'
                          ? 'bg-amber-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-amber-600 hover:bg-amber-50/60'
                      }`}
                    >
                      <span>⚡ Appliances</span>
                      <span className="text-[10px] opacity-80">({DEPARTMENT_SUBCATEGORIES.Appliances.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalDeptTab('Fashion')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                        modalDeptTab === 'Fashion'
                          ? 'bg-violet-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-violet-600 hover:bg-violet-50/60'
                      }`}
                    >
                      <span>👗 Fashion</span>
                      <span className="text-[10px] opacity-80">({DEPARTMENT_SUBCATEGORIES.Fashion.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalDeptTab('all')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        modalDeptTab === 'all'
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      All
                    </button>
                  </div>
                </div>

                {/* Active Selected Types Preview Chips */}
                {Array.isArray(formData.subCategories) && formData.subCategories.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 p-2 bg-white rounded-xl border border-slate-200/60">
                    <span className="text-[11px] font-bold text-slate-500 mr-1">
                      Ticked ({formData.subCategories.length}):
                    </span>
                    {formData.subCategories.map((typeName) => {
                      const isCosm = DEPARTMENT_SUBCATEGORIES.Cosmetics.some(s => s.name === typeName);
                      const isApp = DEPARTMENT_SUBCATEGORIES.Appliances.some(s => s.name === typeName);
                      const colorClass = isCosm
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : isApp
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-violet-50 text-violet-700 border-violet-200';
                      return (
                        <span
                          key={typeName}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${colorClass}`}
                        >
                          <span>{typeName}</span>
                          <button
                            type="button"
                            onClick={() => toggleProductType(typeName)}
                            className="hover:opacity-75 font-bold ml-0.5 cursor-pointer"
                            title="Un-tick"
                          >
                            ✕
                          </button>
                        </span>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, subCategories: [], category: '' }))}
                      className="text-[10px] font-bold text-slate-400 hover:text-rose-600 ml-auto cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                )}

                {/* Tickable Options Grid */}
                <div className="space-y-3">
                  {/* Cosmatics Section */}
                  {(modalDeptTab === 'Cosmetics' || modalDeptTab === 'all') && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider flex items-center gap-1">
                        <span>💄 Cosmetics Types</span>
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {DEPARTMENT_SUBCATEGORIES.Cosmetics.map((sub) => {
                          const isChecked = Array.isArray(formData.subCategories) && formData.subCategories.includes(sub.name);
                          return (
                            <button
                              type="button"
                              key={sub.name}
                              onClick={() => toggleProductType(sub.name)}
                              className={`flex items-center gap-2 p-2 rounded-xl border text-xs font-bold transition-all text-left cursor-pointer ${
                                isChecked
                                  ? 'bg-rose-50 border-rose-500 text-rose-900 shadow-2xs'
                                  : 'bg-white border-slate-200 text-slate-700 hover:border-rose-300 hover:bg-rose-50/30'
                              }`}
                            >
                              <div className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                isChecked ? 'bg-rose-600 border-rose-600 text-white' : 'border-slate-300 bg-white'
                              }`}>
                                {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                              </div>
                              <span className="text-sm shrink-0">{sub.icon}</span>
                              <span className="truncate">{sub.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Appliances Section */}
                  {(modalDeptTab === 'Appliances' || modalDeptTab === 'all') && (
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider flex items-center gap-1">
                        <span>⚡ Appliances Types</span>
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {DEPARTMENT_SUBCATEGORIES.Appliances.map((sub) => {
                          const isChecked = Array.isArray(formData.subCategories) && formData.subCategories.includes(sub.name);
                          return (
                            <button
                              type="button"
                              key={sub.name}
                              onClick={() => toggleProductType(sub.name)}
                              className={`flex items-center gap-2 p-2 rounded-xl border text-xs font-bold transition-all text-left cursor-pointer ${
                                isChecked
                                  ? 'bg-amber-50 border-amber-500 text-amber-900 shadow-2xs'
                                  : 'bg-white border-slate-200 text-slate-700 hover:border-amber-300 hover:bg-amber-50/30'
                              }`}
                            >
                              <div className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                isChecked ? 'bg-amber-600 border-amber-600 text-white' : 'border-slate-300 bg-white'
                              }`}>
                                {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                              </div>
                              <span className="text-sm shrink-0">{sub.icon}</span>
                              <span className="truncate">{sub.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Fashion Section */}
                  {(modalDeptTab === 'Fashion' || modalDeptTab === 'all') && (
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[11px] font-bold text-violet-700 uppercase tracking-wider flex items-center gap-1">
                        <span>👗 Fashion Types</span>
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {DEPARTMENT_SUBCATEGORIES.Fashion.map((sub) => {
                          const isChecked = Array.isArray(formData.subCategories) && formData.subCategories.includes(sub.name);
                          return (
                            <button
                              type="button"
                              key={sub.name}
                              onClick={() => toggleProductType(sub.name)}
                              className={`flex items-center gap-2 p-2 rounded-xl border text-xs font-bold transition-all text-left cursor-pointer ${
                                isChecked
                                  ? 'bg-violet-50 border-violet-500 text-violet-900 shadow-2xs'
                                  : 'bg-white border-slate-200 text-slate-700 hover:border-violet-300 hover:bg-violet-50/30'
                              }`}
                            >
                              <div className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                isChecked ? 'bg-violet-600 border-violet-600 text-white' : 'border-slate-300 bg-white'
                              }`}>
                                {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                              </div>
                              <span className="text-sm shrink-0">{sub.icon}</span>
                              <span className="truncate">{sub.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Product Form / Formulation</label>
                  <input
                    type="text"
                    value={formData.fabric}
                    onChange={e => setFormData({ ...formData, fabric: e.target.value })}
                    placeholder="e.g. Lightweight Gel / Capsule / Serum / Cream"
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Badge Tag</label>
                  <input
                    type="text"
                    value={formData.badge}
                    onChange={e => setFormData({ ...formData, badge: e.target.value })}
                    placeholder="e.g. Best Seller / New"
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Price (LKR) *</label>
                  <input
                    type="number"
                    required
                    value={formData.price}
                    onChange={e => setFormData({ ...formData, price: e.target.value })}
                    placeholder="e.g. 12500"
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Original Price (Strikethrough)</label>
                  <input
                    type="number"
                    value={formData.oldPrice}
                    onChange={e => setFormData({ ...formData, oldPrice: e.target.value })}
                    placeholder="e.g. 15000"
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Stock Quantity</label>
                  <input
                    type="number"
                    value={formData.stockQty}
                    onChange={e => setFormData({ ...formData, stockQty: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Product Barcode / SKU</label>
                  <input
                    type="text"
                    value={formData.barcode}
                    onChange={e => setFormData({ ...formData, barcode: e.target.value })}
                    placeholder="e.g. HAVEITALL-000001 (auto-generated if empty)"
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 font-mono"
                  />
                </div>
              </div>

              {/* Product Variant Mode & Cards Editor (Sizes OR Colour Shades) */}
              <div className="space-y-4 bg-slate-50 p-4 rounded-2xl border border-slate-200/70">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/70 pb-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-800">
                      Product Variants (Size vs Colour Shade)
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Colour shade products do not need sizes, and size products do not need colour shades.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'size', label: 'Size Only' },
                      { id: 'color', label: 'Colour Shades Only' },
                      { id: 'both', label: 'Both' },
                      { id: 'none', label: 'None' }
                    ].map(opt => {
                      const isActive = (formData.variantMode || '') === opt.id || (opt.id === 'none' && !formData.variantMode && !formData.colors?.length && !formData.sizes?.length);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, variantMode: opt.id }))}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                              : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  {/* Colour Shade Section (shown when mode is 'color', 'both', or auto with colors) */}
                  {(formData.variantMode === 'color' || formData.variantMode === 'both' || (!formData.variantMode && (formData.colors?.length > 0))) && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <Palette className="w-3.5 h-3.5 text-blue-600" />
                          <span>Colour Shades ({formData.colors?.length || 0})</span>
                        </label>
                        <span className="text-[10px] text-slate-400">Type shade & Enter (e.g. 11-Aerial Awe, 12-Rose Dust)</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={colorInput}
                          onChange={e => setColorInput(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddColor();
                            }
                          }}
                          placeholder="Type shade name (e.g. 11-Aerial Awe, 18-Petal Pink)..."
                          className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={handleAddColor}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shrink-0 cursor-pointer shadow-2xs"
                        >
                          + Add Shade
                        </button>
                      </div>

                      {/* Editable Colour Shade Cards */}
                      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                        {(formData.colors || []).map((c, idx) => {
                          const variant = (formData.colorVariants || []).find(v => v.name === c) || {
                            name: c,
                            hex: resolveShadeHex(c),
                            finish: formData.fabric || 'Matte',
                            price: '',
                            oldPrice: '',
                            badge: ''
                          };
                          return (
                            <div key={c + idx} className="p-2.5 bg-white rounded-xl border border-slate-200 flex flex-wrap items-center gap-2">
                              <input
                                type="color"
                                value={/^#[0-9a-f]{6}$/i.test(variant.hex) ? variant.hex : '#9b5d62'}
                                onChange={e => handleUpdateColorVariant(c, 'hex', e.target.value)}
                                className="w-8 h-8 rounded-lg border border-slate-200 cursor-pointer p-0.5 shrink-0"
                                title="Pick swatch colour"
                              />
                              <span className="text-xs font-bold text-slate-900 min-w-[110px] truncate">{c}</span>
                              <input
                                type="text"
                                value={variant.finish || ''}
                                onChange={e => handleUpdateColorVariant(c, 'finish', e.target.value)}
                                placeholder="Finish (Matte / Satin)"
                                className="w-28 px-2 py-1 text-[11px] border border-slate-200 rounded-lg"
                              />
                              <input
                                type="number"
                                value={variant.price || ''}
                                onChange={e => handleUpdateColorVariant(c, 'price', e.target.value)}
                                placeholder={`Price (${formData.price || 'Base'})`}
                                className="w-24 px-2 py-1 text-[11px] border border-slate-200 rounded-lg"
                              />
                              <input
                                type="number"
                                value={variant.oldPrice || ''}
                                onChange={e => handleUpdateColorVariant(c, 'oldPrice', e.target.value)}
                                placeholder="Old Price"
                                className="w-22 px-2 py-1 text-[11px] border border-slate-200 rounded-lg"
                              />
                              <input
                                type="text"
                                value={variant.badge || ''}
                                onChange={e => handleUpdateColorVariant(c, 'badge', e.target.value)}
                                placeholder="Badge (BESTSELLER)"
                                className="w-28 px-2 py-1 text-[11px] border border-slate-200 rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveColor(idx)}
                                className="ml-auto p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                title="Remove shade"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          );
                        })}
                        {(!formData.colors || formData.colors.length === 0) && (
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200 text-[11px] text-slate-400 italic">
                            No colour shades added yet.
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        <span className="text-[10px] text-slate-400 mr-1">Quick Add:</span>
                        {['11-Aerial Awe', '12-Rose Dust', '14-Berry Mauve', '18-Petal Pink', '20-Spiced Red', 'Nude', 'Red', 'Pink'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => handleAddPresetColor(preset)}
                            className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 transition-colors cursor-pointer"
                          >
                            +{preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Sizes Section (shown when mode is 'size', 'both', or auto with sizes) */}
                  {(formData.variantMode === 'size' || formData.variantMode === 'both' || (!formData.variantMode && (formData.sizes?.length > 0))) && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <Ruler className="w-3.5 h-3.5 text-blue-600" />
                          <span>Available Sizes / Volumes ({formData.sizes?.length || 0})</span>
                        </label>
                        <span className="text-[10px] text-slate-400">Type size & Enter (e.g. 10 ml, 20 ml, 30 ml, 60 ml)</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={sizeInput}
                          onChange={e => setSizeInput(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddSize();
                            }
                          }}
                          placeholder="Type size / volume (e.g. 10 ml, 20 ml, 30 ml, 50g)..."
                          className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={handleAddSize}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shrink-0 cursor-pointer shadow-2xs"
                        >
                          + Add Size
                        </button>
                      </div>

                      {/* Editable Size Cards */}
                      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                        {(formData.sizes || []).map((s, idx) => {
                          const variant = (formData.sizeVariants || []).find(v => v.label === s) || {
                            label: s,
                            price: '',
                            oldPrice: '',
                            badge: ''
                          };
                          return (
                            <div key={s + idx} className="p-2.5 bg-white rounded-xl border border-slate-200 flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-slate-900 min-w-[85px]">{s}</span>
                              <input
                                type="number"
                                value={variant.price || ''}
                                onChange={e => handleUpdateSizeVariant(s, 'price', e.target.value)}
                                placeholder={`Price (${formData.price || 'Base'})`}
                                className="w-28 px-2 py-1 text-[11px] border border-slate-200 rounded-lg"
                              />
                              <input
                                type="number"
                                value={variant.oldPrice || ''}
                                onChange={e => handleUpdateSizeVariant(s, 'oldPrice', e.target.value)}
                                placeholder="Old Price"
                                className="w-24 px-2 py-1 text-[11px] border border-slate-200 rounded-lg"
                              />
                              <input
                                type="text"
                                value={variant.badge || ''}
                                onChange={e => handleUpdateSizeVariant(s, 'badge', e.target.value)}
                                placeholder="Badge (BEST VALUE)"
                                className="w-32 px-2 py-1 text-[11px] border border-slate-200 rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveSize(idx)}
                                className="ml-auto p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                title="Remove size"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          );
                        })}
                        {(!formData.sizes || formData.sizes.length === 0) && (
                          <div className="p-2.5 bg-white rounded-xl border border-slate-200 text-[11px] text-slate-400 italic">
                            No sizes added yet.
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        <span className="text-[10px] text-slate-400 mr-1">Quick Add:</span>
                        {['10 ml', '20 ml', '30 ml', '50 ml', '60 ml', '100 ml', '50g', '100g'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => handleAddPresetSize(preset)}
                            className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 transition-colors cursor-pointer"
                          >
                            +{preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Product Gallery Images (Multiple Angles for 70% Product View) */}
              <div className="space-y-2 bg-slate-50 p-3.5 rounded-2xl border border-slate-200/70">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-800">
                    Product Gallery Images ({formData.images?.length || 0})
                  </label>
                  <span className="text-[10px] text-cyan-700 font-semibold">
                    Covers 70% Product Gallery
                  </span>
                </div>

                {/* Add Image URL or File Upload */}
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={newImageUrl}
                    onChange={e => setNewImageUrl(e.target.value)}
                    placeholder="Paste image URL (https://...)"
                    className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddImage}
                    className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-semibold shrink-0"
                  >
                    Add Angle
                  </button>
                  <label className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors shadow-xs shrink-0 ${
                    isProcessingImages
                      ? 'bg-cyan-50 border border-cyan-300 text-cyan-700 cursor-wait'
                      : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-700'
                  }`}>
                    {isProcessingImages ? (
                      <Loader2 className="w-3.5 h-3.5 text-cyan-600 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-cyan-600" />
                    )}
                    <span>{isProcessingImages ? 'Processing 4K...' : 'Upload 4K Photos'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={isProcessingImages}
                      className="hidden"
                      onChange={handleImageUpload}
                    />
                  </label>
                </div>

                {/* Thumbnail strip of added images */}
                <div className="flex items-center gap-2 overflow-x-auto py-1 no-scrollbar">
                  {(formData.images || []).map((img, idx) => (
                    <div
                      key={idx}
                      className="relative w-16 h-20 rounded-xl overflow-hidden border border-slate-200 bg-white shrink-0 group shadow-xs"
                    >
                      <img src={img} alt="" className="w-full h-full object-cover" />
                      {idx === 0 && (
                        <span className="absolute bottom-1 left-1 px-1 py-0.5 rounded bg-cyan-700 text-white text-[8px] font-bold">
                          Primary
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(idx)}
                        className="absolute top-1 right-1 p-1 rounded-full bg-black/60 hover:bg-rose-600 text-white transition-colors cursor-pointer"
                        title="Remove image"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-slate-500">
                  Tip: Supports 4K Ultra-HD photos up to 50MB. Upload multiple angles showing packaging, ingredients label, and product texture.
                </p>
              </div>

              {/* Product Expiry Date (Optional / Toggleable) */}
              <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-amber-100 flex items-center justify-center text-amber-700">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-800 block">Product Expiration Date</span>
                      <span className="text-[10px] text-slate-500">For skincare, cosmetics, or perishable goods</span>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={formData.hasExpiryDate}
                      onChange={e => {
                        const checked = e.target.checked;
                        setFormData({
                          ...formData,
                          hasExpiryDate: checked,
                          expiryDate: checked ? (formData.expiryDate || new Date(Date.now() + 365*24*60*60*1000).toISOString().split('T')[0]) : ''
                        });
                      }}
                      className="w-4 h-4 rounded text-cyan-600 focus:ring-cyan-500 border-slate-300"
                    />
                    <span className="text-xs font-semibold text-slate-700">
                      {formData.hasExpiryDate ? 'Add Expiry Date' : 'No Expiry Date (Hidden)'}
                    </span>
                  </label>
                </div>

                {formData.hasExpiryDate && (
                  <div className="pt-2 border-t border-slate-200/60 animate-in fade-in duration-150">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Select Expiry Date *
                    </label>
                    <input
                      type="date"
                      required={formData.hasExpiryDate}
                      value={formData.expiryDate}
                      onChange={e => setFormData({ ...formData, expiryDate: e.target.value })}
                      className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 bg-white font-medium"
                    />
                    <p className="text-[10px] text-emerald-700 mt-1 flex items-center gap-1 font-medium">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span>This date will be clearly displayed on the product detail page for customers.</span>
                    </p>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Description</label>
                  <span className="text-[10px] text-cyan-600 font-medium">Press Enter for new line / paragraph gap</span>
                </div>
                <textarea
                  rows="5"
                  value={formData.description}
                  onChange={e => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Detailed description of the product benefits, active ingredients, and application instructions.&#10;&#10;Press Enter to start a new paragraph with a visible line gap..."
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-cyan-500 leading-relaxed font-sans"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  💡 Tip: Every new line you type here will appear with a clean paragraph gap on the live store.
                </p>
              </div>

              {/* Automated SEO & Google Search Snippet Preview */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-600" />
                    <span className="text-xs font-bold text-slate-800">SEO &amp; Google Search Preview</span>
                  </div>
                  <span className="text-[10px] text-cyan-700 font-semibold bg-cyan-100/60 px-2 py-0.5 rounded-md">
                    Auto-Generated
                  </span>
                </div>

                {/* Live Google Search Card Preview */}
                <div className="p-3 bg-white rounded-lg border border-slate-200 text-left space-y-1 shadow-xs">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-sans">
                    <span className="font-semibold text-slate-700">haveitall.lk</span>
                    <span>&rsaquo; product &rsaquo; {formData.name ? formData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') : 'product-slug'}</span>
                  </div>
                  <div className="text-sm font-semibold text-blue-700 hover:underline cursor-pointer truncate">
                    {formData.seoTitle || (formData.name ? `${formData.name} - Buy Online in Sri Lanka | HaveItAll.lk` : 'Product Title - Buy Online in Sri Lanka | HaveItAll.lk')}
                  </div>
                  <div className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {formData.seoDescription || (formData.name
                      ? `${(formData.description || formData.name).slice(0, 150)} - Rs. ${Number(formData.price || 0).toLocaleString('en-LK')}. 100% Authentic ${formData.brand || 'HaveItAll'} with Islandwide Cash on Delivery in Sri Lanka at HaveItAll.lk.`
                      : 'Product description and pricing information will be indexed by Google and search engines.')}
                  </div>
                </div>

                <div className="space-y-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                      Custom SEO Meta Title (Optional)
                    </label>
                    <input
                      type="text"
                      value={formData.seoTitle}
                      onChange={e => setFormData({ ...formData, seoTitle: e.target.value })}
                      placeholder={formData.name ? `${formData.name} - Buy Online in Sri Lanka | HaveItAll.lk` : 'Auto-generated from product title'}
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-cyan-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                      Custom SEO Meta Description (Optional)
                    </label>
                    <textarea
                      rows="2"
                      value={formData.seoDescription}
                      onChange={e => setFormData({ ...formData, seoDescription: e.target.value })}
                      placeholder="Leave blank to auto-generate from title, price, brand, and description"
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-cyan-500 bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Product Q&A / FAQs Section */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-800">Product Q&amp;A / FAQs (Optional)</span>
                    <p className="text-[11px] text-slate-500">Add common customer questions &amp; answers shown on the product page.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        faqs: [...(prev.faqs || []), { q: '', a: '' }]
                      }))
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    + Add Q&amp;A
                  </button>
                </div>

                {Array.isArray(formData.faqs) && formData.faqs.length > 0 && (
                  <div className="space-y-2.5">
                    {formData.faqs.map((faq, idx) => (
                      <div key={idx} className="p-3 rounded-lg bg-white border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-600">Q&amp;A #{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({
                                ...prev,
                                faqs: (prev.faqs || []).filter((_, i) => i !== idx)
                              }))
                            }
                            className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                        <input
                          type="text"
                          value={faq.q || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormData((prev) => ({
                              ...prev,
                              faqs: (prev.faqs || []).map((item, i) => (i === idx ? { ...item, q: val } : item))
                            }));
                          }}
                          placeholder="Question (e.g., Is this suitable for oily skin?)"
                          className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-cyan-500 bg-white"
                        />
                        <textarea
                          rows="2"
                          value={faq.a || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormData((prev) => ({
                              ...prev,
                              faqs: (prev.faqs || []).map((item, i) => (i === idx ? { ...item, a: val } : item))
                            }));
                          }}
                          placeholder="Answer..."
                          className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-cyan-500 bg-white resize-y"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold shadow-sm"
                >
                  {editingProduct ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* BULK PRODUCT UPLOAD MODAL (CSV & JSON IMPORT)           */}
      {/* ======================================================== */}
      {isBulkUploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-2xl p-6 sm:p-7 space-y-5 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-50 rounded-xl text-emerald-700">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-slate-900">
                    Bulk Product Upload
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Import multiple products at once using CSV or JSON spreadsheets
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkUploadModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step 1: Download Template Callout */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-cyan-600" />
                  <span>Step 1: Download Standard CSV Template</span>
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Use our pre-configured column structure (Name, Barcode, Category, Brand, Price, Images).
                </p>
              </div>
              <button
                type="button"
                onClick={downloadSampleCSVTemplate}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold transition-colors flex items-center gap-1.5 shrink-0 shadow-2xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-cyan-600" />
                <span>Download CSV Template</span>
              </button>
            </div>

            {/* Step 2: Upload Zone */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                Step 2: Upload CSV or JSON File
              </label>
              <div className="border-2 border-dashed border-slate-200 hover:border-cyan-500 rounded-2xl p-6 text-center transition-colors bg-slate-50/50 hover:bg-cyan-50/30">
                <input
                  type="file"
                  id="bulkFileInput"
                  accept=".csv, .json, text/csv, application/json"
                  onChange={handleBulkFileChange}
                  className="hidden"
                />
                <label
                  htmlFor="bulkFileInput"
                  className="cursor-pointer flex flex-col items-center justify-center space-y-2"
                >
                  <div className="w-12 h-12 rounded-2xl bg-cyan-100/70 text-cyan-700 flex items-center justify-center">
                    <FileSpreadsheet className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-cyan-700 hover:underline">
                      Click to choose CSV/JSON file
                    </span>
                    <span className="text-xs text-slate-500"> or drag and drop</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Supports .CSV spreadsheets (Excel compatible) & .JSON catalog arrays
                  </p>
                </label>
              </div>

              {bulkFile && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-cyan-50/80 border border-cyan-200 text-xs">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div>
                      <span className="font-bold text-slate-800">{bulkFile.name}</span>
                      <span className="text-slate-400 ml-2 font-mono text-[10px]">
                        ({(bulkFile.size / 1024).toFixed(1)} KB)
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    {parsedBulkProducts.length} Valid Products Ready
                  </span>
                </div>
              )}

              {bulkUploadError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{bulkUploadError}</span>
                </div>
              )}
            </div>

            {/* Step 3: Preview Table */}
            {parsedBulkProducts.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-800">
                    Step 3: Preview Parsed Products ({parsedBulkProducts.length} detected)
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Showing first {Math.min(parsedBulkProducts.length, 5)} rows
                  </span>
                </div>

                <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-52 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wider sticky top-0">
                      <tr>
                        <th className="px-3 py-2">Item</th>
                        <th className="px-3 py-2">Category</th>
                        <th className="px-3 py-2">Brand</th>
                        <th className="px-3 py-2">Price</th>
                        <th className="px-3 py-2">Stock</th>
                        <th className="px-3 py-2">Barcode</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedBulkProducts.slice(0, 5).map((p, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2 font-semibold text-slate-800 flex items-center gap-2">
                            {p.image ? (
                              <img
                                src={p.image}
                                alt=""
                                className="w-7 h-7 rounded-lg object-cover shrink-0 border border-slate-200"
                              />
                            ) : (
                              <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 shrink-0 flex items-center justify-center text-[10px] font-bold text-slate-400">
                                {p.name?.slice(0, 1) || 'P'}
                              </div>
                            )}
                            <span className="truncate max-w-[140px]">{p.name}</span>
                          </td>
                          <td className="px-3 py-2 text-slate-600">{p.category}</td>
                          <td className="px-3 py-2 text-slate-600">{p.brand}</td>
                          <td className="px-3 py-2 font-bold text-slate-900">{formatPrice(p.price)}</td>
                          <td className="px-3 py-2 text-slate-600">{p.stockQty}</td>
                          <td className="px-3 py-2 font-mono text-[10px] text-slate-400">{p.barcode}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Import Mode Radio */}
                <div className="pt-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Step 4: Select Import Mode
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label
                      className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-2.5 ${
                        bulkImportMode === 'append'
                          ? 'border-cyan-500 bg-cyan-50/50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="bulkImportMode"
                        value="append"
                        checked={bulkImportMode === 'append'}
                        onChange={() => setBulkImportMode('append')}
                        className="mt-0.5 text-cyan-600 focus:ring-cyan-500"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-900">Append to Inventory</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Adds {parsedBulkProducts.length} new items alongside existing {products.length} products.
                        </div>
                      </div>
                    </label>

                    <label
                      className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-2.5 ${
                        bulkImportMode === 'replace'
                          ? 'border-rose-400 bg-rose-50/50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="bulkImportMode"
                        value="replace"
                        checked={bulkImportMode === 'replace'}
                        onChange={() => setBulkImportMode('replace')}
                        className="mt-0.5 text-rose-600 focus:ring-rose-500"
                      />
                      <div>
                        <div className="text-xs font-bold text-rose-900">Replace Entire Catalog</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Replaces current catalog with only the {parsedBulkProducts.length} uploaded items.
                        </div>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Modal Buttons */}
            <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsBulkUploadModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={parsedBulkProducts.length === 0}
                onClick={handleExecuteBulkImport}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold shadow-md transition-colors flex items-center gap-2 ${
                  parsedBulkProducts.length > 0
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Upload className="w-4 h-4" />
                <span>
                  Confirm & Import {parsedBulkProducts.length > 0 ? `${parsedBulkProducts.length} Products` : ''}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
