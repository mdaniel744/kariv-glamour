import { shopCardProduct } from '@/lib/shopCardProduct';
import { getRelatedProducts, getDealerProfileSummary } from '@/lib/base44Server';
import { getProductDealerPreviewData } from '@/lib/productDealerPreviewServer';
import ProductDealerCard from '@/components/product/ProductDealerCard';
import RelatedProducts from '@/components/product/RelatedProducts';
import DealerCustomerReviewsPreview from '@/components/product/DealerCustomerReviewsPreview';

// These components are rendered inside independent server Suspense boundaries.
// Their network calls never block the selected watch's gallery/details.
export async function ProductDealerSection({ product }) {
  const dealerId = product.dealerId;
  if (!dealerId) return null;
  let profile = null;
  try {
    const dealer = await getProductDealerPreviewData(dealerId);
    if (dealer) {
      profile = dealer;
    } else {
      profile = { ...(await getDealerProfileSummary(dealerId) || {}), ratingsAvailable: false };
    }
  } catch (error) {
    console.error('Unable to load product dealer:', error?.message || error);
    profile = { ratingsAvailable: false };
  }
  return <ProductDealerCard product={{ dealerId, dealerName: product.dealerName }} initialProfile={profile} />;
}

export async function RelatedProductsSection({ product, locale }) {
  try {
    const products = await getRelatedProducts(product, 4, locale);
    // Client cards should not serialize the original descriptions of this watch
    // and four other listings into the server-rendered product page.
    const brand = { brand: product.brand, brandSlug: product.brandSlug };
    const cards = products.map(item => ({ ...shopCardProduct(item), comparisonFacts: item.comparisonFacts }));
    return <RelatedProducts product={brand} products={cards} />;
  } catch (error) {
    console.error('Unable to load related watches:', error?.message || error);
    return null;
  }
}

export async function DealerCustomerReviewsSection({ product }) {
  const dealerId = product.dealerId;
  if (!dealerId) return null;
  try {
    const dealer = await getProductDealerPreviewData(dealerId);
    return dealer?.approved ? <DealerCustomerReviewsPreview dealer={dealer} /> : null;
  } catch (error) {
    console.error('Unable to load dealer customer-review preview:', error?.message || error);
    return null;
  }
}
