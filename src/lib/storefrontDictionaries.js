// Only the selected language crosses the server/client boundary.
import 'server-only';
import deCommon from '@/locales/de/common.json';
import deNavigation from '@/locales/de/navigation.json';
import deProducts from '@/locales/de/products.json';
import deBrandcomponents from '@/locales/de/brandComponents.json';
import deFilters from '@/locales/de/filters.json';
import deAdmin from '@/locales/de/admin.json';
import enCommon from '@/locales/en/common.json';
import enNavigation from '@/locales/en/navigation.json';
import enProducts from '@/locales/en/products.json';
import enBrandcomponents from '@/locales/en/brandComponents.json';
import enFilters from '@/locales/en/filters.json';
import enAdmin from '@/locales/en/admin.json';
import csCommon from '@/locales/cs/common.json';
import csNavigation from '@/locales/cs/navigation.json';
import csProducts from '@/locales/cs/products.json';
import csBrandcomponents from '@/locales/cs/brandComponents.json';
import csFilters from '@/locales/cs/filters.json';
import csAdmin from '@/locales/cs/admin.json';
import frCommon from '@/locales/fr/common.json';
import frNavigation from '@/locales/fr/navigation.json';
import frProducts from '@/locales/fr/products.json';
import frBrandcomponents from '@/locales/fr/brandComponents.json';
import frFilters from '@/locales/fr/filters.json';
import frAdmin from '@/locales/fr/admin.json';
import esCommon from '@/locales/es/common.json';
import esNavigation from '@/locales/es/navigation.json';
import esProducts from '@/locales/es/products.json';
import esBrandcomponents from '@/locales/es/brandComponents.json';
import esFilters from '@/locales/es/filters.json';
import esAdmin from '@/locales/es/admin.json';

export const DICTIONARIES = {
  de: { common: deCommon, navigation: deNavigation, products: deProducts, brandComponents: deBrandcomponents, filters: deFilters, admin: deAdmin },
  en: { common: enCommon, navigation: enNavigation, products: enProducts, brandComponents: enBrandcomponents, filters: enFilters, admin: enAdmin },
  cs: { common: csCommon, navigation: csNavigation, products: csProducts, brandComponents: csBrandcomponents, filters: csFilters, admin: csAdmin },
  fr: { common: frCommon, navigation: frNavigation, products: frProducts, brandComponents: frBrandcomponents, filters: frFilters, admin: frAdmin },
  es: { common: esCommon, navigation: esNavigation, products: esProducts, brandComponents: esBrandcomponents, filters: esFilters, admin: esAdmin },
};
