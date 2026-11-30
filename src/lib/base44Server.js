import 'server-only';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { productSlug } from '@/lib/slug';
import { selectRelatedProducts } from '@/lib/relatedProducts';
import { Products, Brands, Collections, LegalPages, STORE_ID, isCatalogDatabaseConfigured, resolveProductLocale } from '@/lib/supabaseData';
import { withReviewedCardTitle } from '@/lib/listingEditorial';
import { getLegalPageFallback, mergeLegalPageFallbacks, withCzechLegalFallback } from '@/lib/legalPageFallbacks';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { loadIdentities } from '@/lib/orderIdentities';
import { loadApprovedDealerReviews, summarizeDealerReviews } from '@/lib/dealerReviewsData';

export const getProductById = cache(async (id) => {
  if (!id) return null;
  try {
    return await Products.get(id);
  } catch (error) {
    console.error('Unable to load product from Supabase:', error?.message || error);
    return null;
  }
});

// Public product pages can share a short-lived lookup across visits. Checkout
// deliberately keeps the uncached Products.get read in getProductById above.
// Existing catalog writes invalidate this through revalidatePath('/', 'layout').
const loadProductBySlug = unstable_cache(
  async (slug) => {
    if (!isCatalogDatabaseConfigured) throw new Error('Public product lookup requires a configured catalogue.');
    const exactMatches = await Products.filter({ slug, isPublished: true }, '-created_date', 1, 0);
    if (exactMatches[0]) return exactMatches[0];

    // Fallback to a title-derived slug match for any product still missing
    // a real `slug` value (should be rare now that Supabase is the source).
    // Let failures escape the cache callback so a transient outage cannot
    // turn a valid legacy product URL into a cached "not found" result.
    const products = await Products.filter({ isPublished: true }, '-updated_date');
    return products.find((p) => productSlug(p) === slug || ['de', 'en', 'cs'].some((locale) => p[`slug_${locale}`] === slug)) || null;
  },
  ['public-product-by-slug-v5-published', STORE_ID],
  { revalidate: 60 },
);

export const getProductBySlug = cache(async (slug) => {
  if (!slug) return null;
  try {
    return await loadProductBySlug(slug);
  } catch (error) {
    console.error('Unable to load product by slug from Supabase:', error?.message || error);
    // Only a successful lookup may declare a product missing. A failed read
    // must not turn an existing URL into a 404/noindex response or cached page.
    throw error;
  }
});

export async function getRelatedProducts(product, limit = 4, locale) {
  if (!product?.brand) return [];
  try {
    // Reuse the catalog already loaded while browsing this brand.
    const records = await loadBrandProducts(product.brand, locale);
    return selectRelatedProducts(product, records, limit);
  } catch (error) {
    console.error('Unable to load related products from Supabase:', error?.message || error);
    return [];
  }
}

export async function getBrands(limit = 100) {
  try {
    return await Brands.list('brandName', limit, 0);
  } catch (error) {
    console.error('Unable to load brands from Supabase:', error?.message || error);
    return [];
  }
}

// Cache anonymous catalogue reads only; inventory is refreshed every minute.
// v2 excludes old cache entries with incomplete/unnormalized translations.
const loadBrandBySlug = unstable_cache(
  async (slug) => (await Brands.filter({ slug }, '-created_date', 1, 0))[0] || null,
  ['public-brand-v2', STORE_ID],
  { revalidate: 300 },
);
function localizeProductCards(products, locale) {
  // The guard needs both source and translated copy. Project first, then trim the cached record.
  return products.map((product) => {
    const card = withReviewedCardTitle(product, locale);
    // A title-derived legacy URL is based on the original name, before localization.
    const canonical = !product.slug && locale ? { ...card, slug: productSlug(product) } : card;
    return resolveProductLocale(canonical, locale);
  });
}

const fetchBrandProducts = async (brandName, locale) => {
  const products = await Products.filter({ brand: brandName, isPublished: true }, '-created_date');
  return localizeProductCards(products, locale);
};

// Next's development data cache rejects individual values larger than 2 MB.
// Large brands can exceed that once their image galleries and translations are
// included, causing the preview to show an empty catalogue. Request-local
// memoization keeps duplicate reads out of a render in development. In
// production, locale stays in the call signature so each language's shaped
// result receives its own persistent cache entry.
export const loadBrandProducts = process.env.NODE_ENV === 'development'
  ? cache(fetchBrandProducts)
  : unstable_cache(
      fetchBrandProducts,
      ['public-brand-products-v4', STORE_ID],
      { revalidate: 60 },
    );
const loadBrandCollections = unstable_cache(
  (brandName) => Collections.filter({ brand: brandName }, 'collectionName'),
  ['public-brand-collections-v2', STORE_ID],
  { revalidate: 300 },
);

// Metadata and page rendering share the same lookup within a request.
export const getBrandBySlug = cache(async (slug, hasStaticBrand = false) => {
  if (!slug) return null;
  if (isCatalogDatabaseConfigured === false && !hasStaticBrand) throw new Error('Brand catalog is not configured');
  try {
    return await loadBrandBySlug(slug);
  } catch (error) {
    console.error('Unable to load brand from Supabase:', error?.message || error);
    if (!hasStaticBrand) throw error;
    return null;
  }
});

export const getBrandPageData = cache(async (slug, brandName, locale) => {
  const brand = await getBrandBySlug(slug, Boolean(brandName));
  const resolvedName = brand?.brandName || brandName;

  if (!resolvedName) {
    return { brand, products: [], collections: [] };
  }

  const [productsResult, collectionsResult] = await Promise.allSettled([
    loadBrandProducts(resolvedName, locale),
    loadBrandCollections(resolvedName),
  ]);

  for (const result of [productsResult, collectionsResult]) {
    if (result.status === 'rejected') {
      console.error('Unable to load brand catalogue:', result.reason?.message || result.reason);
    }
  }

  return {
    brand,
    // A failed read is different from a successfully loaded empty catalogue:
    // the client may retry a transient failure, but must not refetch empty data.
    products: productsResult.status === 'fulfilled' ? productsResult.value : null,
    collections: collectionsResult.status === 'fulfilled' ? collectionsResult.value : null,
  };
});

// Home page sections previously fetched with dataClient.entities.Products.filter
// directly from the visitor's own browser to Supabase's cloud servers — every
// other page on the site is server-rendered and only ever needs the visitor to
// reach this server, not a third-party service directly. Fetching these here
// instead removes that dependency entirely and gets the same locale trimming
// as everything else.
export async function getHomeFeaturedSections(locale) {
  const sections = await Promise.allSettled([
    Products.filter({ isPublished: true, isFeatured: true }, '-created_date', 4),
    Products.filter({ isPublished: true, isNewArrival: true }, '-created_date', 4),
    Products.filter({ isPublished: true, isCertifiedPreOwned: true }, '-created_date', 4),
  ]);
  const [featured, newArrivals, certifiedPreOwned] = sections.map((result) => {
    if (result.status === 'rejected') {
      console.error('Unable to load home page section from Supabase:', result.reason?.message || result.reason);
    }
    return result.status === 'fulfilled' ? localizeProductCards(result.value, locale) : [];
  });
  return { featured, newArrivals, certifiedPreOwned };
}

const loadHomeBrandMarquee = unstable_cache(
  async () => (await Brands.list())
    .filter((brand) => brand.brandLogoLight)
    .map(({ slug, brandName, brandLogoLight, brandLogoDark }) => ({
      slug, brandName, brandLogoLight, brandLogoDark,
    })),
  ['home-brand-marquee', STORE_ID],
  { revalidate: 300 },
);

export async function getHomeBrandMarquee() {
  try {
    return await loadHomeBrandMarquee();
  } catch (error) {
    console.error('Unable to load home page brands from Supabase:', error?.message || error);
    // A temporary server-side failure can still use the old client fallback.
    return null;
  }
}

export async function getPublishedProducts(limit) {
  try {
    return await Products.filter({ isPublished: true }, '-updated_date', limit, 0);
  } catch (error) {
    console.error('Unable to load products for sitemap:', error?.message || error);
    // Let Next retain the previous sitemap on revalidation failures instead
    // of publishing and caching a successful response with every watch gone.
    throw error;
  }
}

export async function getLegalPages(limit) {
  return mergeLegalPageFallbacks(await LegalPages.list('title', limit, 0));
}

export async function getLegalPageBySlug(slug) {
  if (!slug) return null;
  try {
    if (isCatalogDatabaseConfigured === false) throw new Error('Legal catalog is not configured');
    const records = await LegalPages.filter({ slug }, '-created_date', 1, 0);
    return records[0] ? withCzechLegalFallback(records[0]) : getLegalPageFallback(slug);
  } catch (error) {
    console.error('Unable to load legal page from Supabase:', error?.message || error);
    const fallback = getLegalPageFallback(slug);
    if (fallback) return fallback;
    throw error;
  }
}

// dealer_profiles may not exist yet — this read is wrapped so the page
// degrades gracefully until that table is available.
async function getRealDealerProfile(userId) {
  try {
    const { data, error } = await supabaseAdmin
      .from('dealer_profiles').select('*').eq('store_id', STORE_ID).eq('user_id', userId).maybeSingle();
    if (error || !data) return null;
    return {
      displayName: data.display_name || '',
      bio: data.bio || '',
      logoImage: data.logo_image || '',
      bannerImage: data.banner_image || '',
      location: data.location || '',
      specialties: data.specialties || [],
      establishedYear: data.established_year || null,
      responseTime: data.response_time || '',
      websiteUrl: data.website_url || '',
      averageRating: 0,
      totalReviews: 0,
    };
  } catch {
    return null; // table doesn't exist yet
  }
}

// Until a dealer fills out their real DealerProfileSettings form (or while
// the dealer_profiles table doesn't exist at all yet), fall back to what we
// already have on file — their approved application's company name/website,
// and their Clerk account photo — rather than showing a bare "Dealer"
// placeholder with no image.
async function getFallbackDealerProfile(userId) {
  const [application, identities] = await Promise.all([
    supabaseAdmin
      .from('dealer_applications').select('company_name, website, status')
      .eq('store_id', STORE_ID).eq('dealer_user_id', userId)
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => data).catch(() => null),
    loadIdentities([userId]),
  ]);
  const approvedApplication = application?.status === 'approved' ? application : null;
  const identity = identities.get(userId);
  const displayName = approvedApplication?.company_name || identity?.fullName || '';
  const logoImage = identity?.imageUrl || '';
  if (!displayName && !logoImage) return null;

  return {
    displayName,
    bio: '', bannerImage: '', location: '', specialties: [], establishedYear: null, responseTime: '',
    websiteUrl: approvedApplication?.website || '',
    logoImage,
    averageRating: 0,
    totalReviews: 0,
  };
}

export async function getDealerProfileSummary(userId) {
  if (!userId) return null;
  return (await getRealDealerProfile(userId)) || (await getFallbackDealerProfile(userId));
}

export async function getDealerPageData(userId) {
  if (!userId) {
    return { profile: null, listings: [], reviews: [] };
  }

  const [listingsResult, reviewsResult, identitiesResult, profileResult, approvalResult] = await Promise.allSettled([
    Products.filter({ dealerId: userId, isPublished: true }, '-created_date', 100, 0),
    loadApprovedDealerReviews(userId, 100),
    loadIdentities([userId]),
    getDealerProfileSummary(userId),
    supabaseAdmin
      .from('dealer_applications')
      .select('id, status')
      .eq('store_id', STORE_ID)
      .eq('dealer_user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) throw error;
        return data;
      }),
  ]);
  const listings = listingsResult.status === 'fulfilled' ? listingsResult.value : [];
  const reviews = reviewsResult.status === 'fulfilled' ? reviewsResult.value : [];
  const identities = identitiesResult.status === 'fulfilled' ? identitiesResult.value : new Map();
  const identity = identities.get(userId);
  const summary = summarizeDealerReviews(reviews);
  const savedProfile = profileResult.status === 'fulfilled' ? profileResult.value : null;
  const latestApplication = approvalResult.status === 'fulfilled' ? approvalResult.value : null;
  const approvedApplication = latestApplication?.status === 'approved' ? latestApplication : null;
  const displayName = savedProfile?.displayName || identity?.fullName || listings[0]?.dealerName || 'Dealer';

  if (listingsResult.status === 'rejected') {
    console.error('Unable to load dealer listings from Supabase:', listingsResult.reason?.message || listingsResult.reason);
  }
  if (reviewsResult.status === 'rejected') {
    console.error('Unable to load dealer reviews from Supabase:', reviewsResult.reason?.message || reviewsResult.reason);
  }

  return {
    profile: {
      userId,
      ...(savedProfile || {}),
      displayName,
      verifiedStatus: approvedApplication ? 'verified' : 'unverified',
      ...summary,
    },
    listings,
    reviews,
  };
}
