import { useEffect, useState } from 'react';
import { useBrandCatalog } from '@/components/shared/BrandCatalogProvider';
import { useLanguage } from '@/lib/languageContext';
import { readPublicBrandCards } from '@/actions/publicBrandCards';

const EMPTY_PRODUCTS = [];
const pendingReads = new Map();

function recoverBrandProducts(brandName, locale) {
  const key = JSON.stringify([brandName, locale]);
  if (!pendingReads.has(key)) {
    const request = readPublicBrandCards(brandName, locale).finally(() => pendingReads.delete(key));
    pendingReads.set(key, request);
  }
  return pendingReads.get(key);
}

export function useBrandProducts(brandName) {
  const catalog = useBrandCatalog(brandName);
  const { locale } = useLanguage();
  const initialProducts = Array.isArray(catalog?.products) ? catalog.products : null;
  const [state, setState] = useState({ brandName, locale, products: EMPTY_PRODUCTS, loading: true, error: null });

  useEffect(() => {
    // An empty server result is still a complete result, not a reason to fetch.
    if (initialProducts !== null) return;
    let active = true;
    setState({ brandName, locale, products: EMPTY_PRODUCTS, loading: true, error: null });
    recoverBrandProducts(brandName, locale)
      .then((data) => {
        if (active) setState({ brandName, locale, products: data, loading: false, error: null });
      })
      .catch((error) => {
        if (active) setState({ brandName, locale, products: EMPTY_PRODUCTS, loading: false, error });
      });
    return () => { active = false; };
  }, [brandName, locale, initialProducts]);

  if (initialProducts !== null) return { products: initialProducts, loading: false, error: null };
  if (state.brandName !== brandName || state.locale !== locale) return { products: EMPTY_PRODUCTS, loading: true, error: null };
  return state;
}
