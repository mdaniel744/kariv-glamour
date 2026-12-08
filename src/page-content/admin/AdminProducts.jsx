import React, { useState, useEffect } from 'react';
import { createProduct, updateProduct, deleteProduct, getAdminProductForEditor, getAdminProductSummaries } from '@/actions/products';
import { useTranslation } from 'react-i18next';
import { formatPrice, BRAND_DATA, CONDITIONS, GENDERS, CASE_MATERIALS, DIAL_COLORS, MOVEMENT_TYPES, WATCH_SHAPES } from '@/lib/constants';
import { Plus, Pencil, Trash2, X, Save, Search } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import BilingualField from '@/components/admin/BilingualField';
import ProductCategorySidebar from '@/components/admin/ProductCategorySidebar';
import ImageUploader from '@/components/shared/ImageUploader';
import { getBrandCollectionsByName } from '@/lib/brandCollectionRegistry';
import { PRODUCT_SOURCE_LOCALE, SUPPORTED_LOCALES } from '@/lib/locales';
import { accessoryIncluded, UNAVAILABLE_REASONS } from '@/lib/listingFacts';
import { suggestListingCopy } from '@/lib/listingCopyDraft';

const PAGE_SIZE = 50;

export default function AdminProducts() {
  const { t } = useTranslation('admin');
  const { toast } = useToast();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [selectedCollection, setSelectedCollection] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [opening, setOpening] = useState(false);
  const [loadError, setLoadError] = useState('');
  const collectionOptions = getBrandCollectionsByName(form.brand).map((collection) => collection.name);
  const legacyPrice = editing && editing !== 'new' && form.currency !== 'EUR';
  const priceCurrency = editing === 'new' ? 'EUR' : form.currency;
  const translationFields = { form, setForm, locales: SUPPORTED_LOCALES, fallbackLocale: PRODUCT_SOURCE_LOCALE };
  const copySuggestions = editing === 'new' && form.productTitle_en?.trim() ? suggestListingCopy(form) : {};

  const loadProducts = async () => {
    setLoading(true);
    setLoadError('');
    try {
      setProducts(await getAdminProductSummaries());
    } catch (e) { setLoadError(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadProducts(); }, []);

  const openNew = () => {
    setForm({ brand: '', collection: '', model: '', referenceNumber: '', price: '', condition: '', gender: '', caseDiameter: '', caseMaterial: '', dialColor: '', braceletMaterial: '', movementType: '', yearOfProduction: '', availability: 'In Stock', featured: false, isNewArrival: false, isCertifiedPreOwned: false, isVintage: false, authenticationStatus: 'Pending', boxIncluded: null, papersIncluded: null, productTitle_de: '', productTitle_en: '', shortDescription_de: '', shortDescription_en: '', productDescription_de: '', productDescription_en: '' });
    setEditing('new');
  };

  const openEdit = async (id) => {
    setOpening(true);
    try {
      const product = await getAdminProductForEditor(id);
      if (!product) throw new Error(t('productUnavailable'));
      setForm({ ...product, featured: product.isFeatured });
      setEditing(product.id);
    } catch (e) {
      toast({ title: t('error'), description: e.message, variant: 'destructive' });
    } finally {
      setOpening(false);
    }
  };

  const handleSave = async () => {
    try {
      const payload = {
        ...form,
        price: Number(form.price) || 0,
        yearOfProduction: Number(form.yearOfProduction) || undefined,
        productTitle: form.productTitle_en || form.productTitle || form.productTitle_de || '',
        shortDescription: form.shortDescription_en || form.shortDescription || form.shortDescription_de || '',
        productDescription: form.productDescription_en || form.productDescription || form.productDescription_de || '',
        slug: form.slug || (form.productTitle_en || form.productTitle || form.productTitle_de || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
      };
      const result = editing === 'new'
        ? await createProduct(payload)
        : await updateProduct(editing, payload);
      toast({
        title: editing === 'new' ? t('productCreated') : t('productUpdated'),
        description: result.translationWarning,
      });
      setEditing(null);
      loadProducts();
    } catch (e) {
      toast({ title: t('error'), description: e.message, variant: "destructive" });
    }
  };

  const handleDelete = async (id) => {
    if (!confirm(t('deleteConfirmProduct'))) return;
    try {
      await deleteProduct(id);
      toast({ title: t('productDeleted') });
      loadProducts();
    } catch (e) {
      toast({ title: t('error'), description: e.message, variant: "destructive" });
    }
  };

  const handleImageUrlChange = (url) => {
    setForm((current) => {
      const oldImages = current.productImages || [];
      const productImages = oldImages.filter((image) => image !== current.featuredImage && image !== url);
      if (url) productImages.unshift(url);
      const details = {};
      for (const field of ['imageAlts', 'imageTitles', 'imageDescriptions']) {
        details[field] = productImages.map((image) => current[field]?.[oldImages.indexOf(image)] || '');
      }
      return { ...current, ...details, featuredImage: url || '', productImages };
    });
  };

  const handleBrandChange = (brand) => {
    const validCollections = getBrandCollectionsByName(brand).map((collection) => collection.name);
    setForm((current) => ({
      ...current,
      brand,
      collection: validCollections.includes(current.collection) ? current.collection : '',
    }));
  };

  const Field = ({ label, name, type = 'text', options, onChange, ...props }) => (
    <div>
      <label className="text-[10px] tracking-[0.1em] uppercase text-[#8E8E93] block mb-1">{label}</label>
      {type === 'select' ? (
        <select value={form[name] || ''} onChange={onChange || (e => setForm({...form, [name]: e.target.value}))} className="w-full bg-[#0A0A0B] border border-white/10 text-xs text-[#E5E5E5] px-3 py-2 outline-none focus:border-[#C5A367] disabled:cursor-not-allowed disabled:opacity-50" {...props}>
          <option value="">—</option>
          {options.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : type === 'inclusion' ? (
        <select value={form[name] == null ? '' : String(form[name])} onChange={(e) => setForm({ ...form, [name]: accessoryIncluded(e.target.value) })} className="bg-[#0A0A0B] border border-white/10 px-3 py-2 text-xs text-[#E5E5E5]">
          <option value="">-</option>
          <option value="true">{t('products:boolean.yes')}</option>
          <option value="false">{t('products:boolean.no')}</option>
        </select>
      ) : type === 'checkbox' ? (
        <input type="checkbox" checked={!!form[name]} onChange={onChange || (e => setForm({...form, [name]: e.target.checked}))} className="accent-[#C5A367]" {...props} />
      ) : type === 'textarea' ? (
        <textarea value={form[name] || ''} onChange={onChange || (e => setForm({...form, [name]: e.target.value}))} rows={3} className="w-full bg-[#0A0A0B] border border-white/10 text-xs text-[#E5E5E5] px-3 py-2 outline-none focus:border-[#C5A367] resize-none" {...props} />
      ) : (
        <input type={type} value={form[name] || ''} onChange={onChange || (e => setForm({...form, [name]: e.target.value}))} className="w-full bg-[#0A0A0B] border border-white/10 text-xs text-[#E5E5E5] px-3 py-2 outline-none focus:border-[#C5A367]" {...props} />
      )}
    </div>
  );

  if (editing !== null) {
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-xl font-display text-[#E5E5E5] font-light">{editing === 'new' ? t('addProduct') : t('editProduct')}</h1>
          <button onClick={() => setEditing(null)} className="text-[#8E8E93] hover:text-[#E5E5E5]"><X size={18} /></button>
        </div>
        <div className="grid md:grid-cols-3 gap-4 mb-6">
          <Field label={t('fields.brand')} name="brand" type="select" options={BRAND_DATA.map(b => b.name)} onChange={(e) => handleBrandChange(e.target.value)} />
          <Field label={t('fields.collection')} name="collection" type="select" options={collectionOptions} disabled={!form.brand} />
          <Field label={t('fields.model')} name="model" />
          <Field label={t('fields.referenceNumber')} name="referenceNumber" />
          <Field label={`${t('fields.price')}${priceCurrency ? ' (' + priceCurrency + ')' : ''}`} name="price" type="number" disabled={legacyPrice} />
          {legacyPrice && <button type="button" className="text-left text-sm text-primary underline" onClick={() => setForm(current => ({ ...current, currency: 'EUR', price: '', salePrice: '' }))}>{t('enterEuroPrices')}</button>}
          <Field label={t('fields.condition')} name="condition" type="select" options={CONDITIONS} />
          <Field label={t('fields.gender')} name="gender" type="select" options={GENDERS} />
          <Field label={t('fields.year')} name="yearOfProduction" type="number" />
          <Field label={t('fields.caseDiameter')} name="caseDiameter" placeholder="e.g. 41mm" />
          <Field label={t('fields.caseMaterial')} name="caseMaterial" type="select" options={CASE_MATERIALS} />
          <Field label={t('fields.dialColor')} name="dialColor" type="select" options={DIAL_COLORS} />
          <Field label={t('fields.braceletMaterial')} name="braceletMaterial" />
          <Field label={t('fields.movementType')} name="movementType" type="select" options={MOVEMENT_TYPES} />
          <Field label={t('fields.watchShape')} name="watchShape" type="select" options={WATCH_SHAPES} />
          <Field label={t('fields.availability')} name="availability" type="select" options={['In Stock', 'Out of Stock', ...UNAVAILABLE_REASONS]} onChange={(event) => {
            const availability = event.target.value;
            setForm((current) => ({ ...current, availability, stockQuantity: availability === 'In Stock' ? Math.max(1, current.stockQuantity || 0) : 0 }));
          }} />
          <Field label={t('fields.authentication')} name="authenticationStatus" type="select" options={['Authenticated', 'Pending', 'Not Verified']} />
        </div>
        <div className="grid gap-4 mb-6">
          <BilingualField {...translationFields} label={t('fields.productTitle')} name="productTitle" />
          {Object.keys(copySuggestions).length > 0 && (
            <button type="button" className="justify-self-start min-h-10 border border-white/20 px-3 text-xs text-[#E5E5E5]"
              onClick={() => setForm((current) => ({
                ...current, ...Object.fromEntries(Object.entries(copySuggestions).map(([field, value]) => [`${field}_en`, value])),
              }))}>
              {t('draftListingCopy')}
            </button>
          )}
          <BilingualField {...translationFields} label={t('fields.shortDescription')} name="shortDescription" type="textarea" />
          <BilingualField {...translationFields} label={t('fields.fullDescription')} name="productDescription" type="textarea" />
          <BilingualField {...translationFields} label={t('fields.seoTitle')} name="metaTitle" />
          <BilingualField {...translationFields} label={t('fields.seoDescription')} name="metaDescription" type="textarea" />
        </div>
        <div className="flex flex-wrap gap-6 mb-6">
          <Field label={t('fields.featured')} name="featured" type="checkbox" />
          <Field label={t('fields.newArrival')} name="isNewArrival" type="checkbox" />
          <Field label={t('fields.certifiedPreOwned')} name="isCertifiedPreOwned" type="checkbox" />
          <Field label={t('fields.vintage')} name="isVintage" type="checkbox" />
          <Field label={t('fields.boxIncluded')} name="boxIncluded" type="inclusion" />
          <Field label={t('fields.papersIncluded')} name="papersIncluded" type="inclusion" />
        </div>
        <div className="mb-6">
          <label className="text-[10px] tracking-[0.1em] uppercase text-[#8E8E93] block mb-2">{t('fields.productImage')}</label>
          <ImageUploader
            purpose="product"
            value={form.featuredImage}
            onChange={handleImageUrlChange}
            previewClassName="w-20 h-20 object-cover border border-white/10"
            dropzoneClassName="bg-[#0A0A0B] border-white/10 hover:border-[#C5A367]/50"
          />
        </div>
        <button onClick={handleSave} className="flex items-center gap-2 bg-[#C5A367] text-[#0A0A0B] text-[11px] tracking-[0.12em] uppercase font-medium px-6 py-3 hover:bg-[#B8944F] transition-colors">
          <Save size={14} /> {t('saveProduct')}
        </button>
      </div>
    );
  }

  const filtered = products.filter(p => {
    if (selectedBrand && (p.brand || '- Unassigned') !== selectedBrand) return false;
    if (selectedCollection && (p.collection || '— Unclassified') !== selectedCollection) return false;
    if (searchQuery) {
      const q = searchQuery.trim().toLowerCase();
      return [p.productTitle, ...SUPPORTED_LOCALES.map((locale) => p[`productTitle_${locale}`]), p.referenceNumber, p.model, p.id, p.slug]
        .some((value) => String(value || '').toLowerCase().includes(q));
    }
    return true;
  });

  const handleSelectBrand = (brand) => { setPage(1); setSelectedBrand(brand); setSelectedCollection(null); };
  const handleSelectCollection = (brand, col) => { setPage(1); setSelectedBrand(brand); setSelectedCollection(col); };
  const handleSelectAll = () => handleSelectBrand(null);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visibleProducts = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const headerLabel = selectedCollection || selectedBrand || 'All Products';

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-display text-[#E5E5E5] font-light">{t('products')}</h1>
          {filtered.length !== products.length && (
            <p className="text-[10px] text-[#8E8E93] mt-0.5">{filtered.length} of {products.length} · {headerLabel}</p>
          )}
        </div>
        <button disabled={opening} onClick={openNew} className="flex items-center gap-2 bg-[#C5A367] text-[#0A0A0B] text-[11px] tracking-[0.12em] uppercase font-medium px-4 py-2.5 hover:bg-[#B8944F] transition-colors">
          <Plus size={14} /> {t('addProduct')}
        </button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[...Array(3)].map((_, i) => <div key={i} className="h-16 bg-[#111] animate-pulse" />)}
        </div>
      ) : loadError ? (
        <div role="alert" className="py-8">
          <p>{t('catalogLoadFailed')}</p>
          <button onClick={loadProducts} className="underline">{t('retry')}</button>
        </div>
      ) : products.length === 0 ? (
        <div className="text-center py-16 border border-white/5">
          <p className="text-[#8E8E93] text-sm mb-4">{t('noProducts')}</p>
          <button onClick={openNew} className="text-[#C5A367] text-xs">{t('addFirst')}</button>
        </div>
      ) : (
        <div className="flex flex-col gap-4 md:flex-row">
          <ProductCategorySidebar
            products={products}
            selectedBrand={selectedBrand}
            selectedCollection={selectedCollection}
            onSelectBrand={handleSelectBrand}
            onSelectCollection={handleSelectCollection}
            onSelectAll={handleSelectAll}
          />
          <div className="flex-1 min-w-0">
            <div className="relative mb-3">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#555]" />
              <input
                value={searchQuery}
                onChange={e => { setPage(1); setSearchQuery(e.target.value); }}
                aria-label={t('catalogSearch')}
                placeholder={t('catalogSearch')}
                className="w-full bg-[#111] border border-white/5 text-xs text-[#E5E5E5] pl-9 pr-3 py-2.5 outline-none focus:border-[#C5A367]"
              />
            </div>
            {filtered.length === 0 ? (
              <div className="text-center py-12 border border-white/5">
                <p className="text-[#8E8E93] text-sm">No products match this filter.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {visibleProducts.map(p => (
                  <div key={p.id} className="flex items-center gap-4 bg-[#111] border border-white/5 p-3">
                    <div className="w-12 h-12 bg-[#1A1A1A] flex-shrink-0 overflow-hidden">
                      {p.featuredImage && <img src={p.featuredImage} alt="" className="w-full h-full object-cover" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-[#E5E5E5] truncate">{p.productTitle_de || p.productTitle}</p>
                      <p className="text-[10px] text-[#8E8E93]">{p.brand}{p.collection ? ` · ${p.collection}` : ''} · {p.condition} · {p.availability}</p>
                    </div>
                    <span className="text-xs text-[#C5A367] font-medium">{p.currency ? formatPrice(p.price, p.currency) : p.price}</span>
                    <div className="flex gap-2">
                      <button disabled={opening} aria-label={`${t('editProduct')} — ${p.productTitle}`} onClick={() => openEdit(p.id)} className="text-[#8E8E93] hover:text-[#C5A367]"><Pencil size={14} /></button>
                      <button disabled={opening} aria-label={`${t('delete')} — ${p.productTitle}`} onClick={() => handleDelete(p.id)} className="text-[#8E8E93] hover:text-red-400"><Trash2 size={14} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {totalPages > 1 && (
              <nav aria-label={t('catalogPages')} className="flex items-center justify-between gap-3 py-4 text-xs">
                <button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="px-2 py-2 disabled:opacity-40">{t('common:previous')}</button>
                <span aria-live="polite">{t('common:page')} {currentPage} / {totalPages}</span>
                <button disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)} className="px-2 py-2 disabled:opacity-40">{t('common:next')}</button>
              </nav>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
