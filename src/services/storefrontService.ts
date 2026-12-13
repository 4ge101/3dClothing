import {
  isMissingSchemaError,
  isSupabaseConfigured,
  MISSING_SCHEMA_HELP,
  supabase,
} from '@/lib/supabase';
import type {
  Category,
  Collection,
  DeliveryQuote,
  DeliveryZone,
  DiscountValidationResult,
  Hero3DAsset,
  HomepageSection,
  OrderConfirmationPayload,
  Product,
  ProductVariant,
  PromotionalBanner,
  StoreSettings,
  TrackedOrder,
  WorldSceneConfig,
} from '@/types/database';
import { fetchPublishedHero3DAsset, fetchWorldSceneConfig } from './hero3dService';
import type { CodCheckoutFormValues } from '@/lib/validation';

const PRODUCT_SELECT = `
  *,
  category:categories(*),
  collection:collections(*),
  images:product_images(*),
  variants:product_variants(*)
`;

function assertConfigured() {
  if (!isSupabaseConfigured) {
    throw new Error('Database connection is not configured yet.');
  }
}

export async function fetchStoreSettingsWithStatus(): Promise<{
  settings: StoreSettings | null;
  schemaMissing: boolean;
}> {
  if (!isSupabaseConfigured) return { settings: null, schemaMissing: false };
  const { data, error } = await supabase
    .from('store_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error)) {
      return { settings: null, schemaMissing: true };
    }
    throw new Error(error.message);
  }
  return { settings: data as StoreSettings | null, schemaMissing: false };
}

export async function fetchStoreSettings(): Promise<StoreSettings | null> {
  const { settings } = await fetchStoreSettingsWithStatus();
  return settings;
}

export async function fetchHomepageBundle(): Promise<{
  sections: HomepageSection[];
  banners: PromotionalBanner[];
  categories: Category[];
  collections: Collection[];
  allProducts: Product[];
  featuredProducts: Product[];
  newArrivals: Product[];
  bestSellers: Product[];
  publishedHero: Hero3DAsset | null;
  worldConfig: WorldSceneConfig | null;
}> {
  if (!isSupabaseConfigured) {
    return {
      sections: [],
      banners: [],
      categories: [],
      collections: [],
      allProducts: [],
      featuredProducts: [],
      newArrivals: [],
      bestSellers: [],
      publishedHero: null,
      worldConfig: null,
    };
  }

  const [
    sectionsRes,
    bannersRes,
    categoriesRes,
    collectionsRes,
    productsRes,
    publishedHero,
    worldConfig,
  ] = await Promise.all([
    supabase
      .from('homepage_sections')
      .select('*')
      .eq('is_enabled', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('promotional_banners')
      .select('*')
      .eq('is_enabled', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('categories')
      .select('*')
      .eq('is_visible', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('collections')
      .select('*')
      .eq('is_visible', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('products')
      .select(PRODUCT_SELECT)
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(48),
    fetchPublishedHero3DAsset(),
    fetchWorldSceneConfig(),
  ]);

  const queryErrors = [
    sectionsRes.error,
    bannersRes.error,
    categoriesRes.error,
    collectionsRes.error,
    productsRes.error,
  ].filter(Boolean);

  if (queryErrors.some((e) => isMissingSchemaError(e))) {
    return {
      sections: [],
      banners: [],
      categories: [],
      collections: [],
      allProducts: [],
      featuredProducts: [],
      newArrivals: [],
      bestSellers: [],
      publishedHero: null,
      worldConfig: null,
    };
  }

  if (sectionsRes.error) throw new Error(sectionsRes.error.message);
  if (bannersRes.error) throw new Error(bannersRes.error.message);
  if (categoriesRes.error) throw new Error(categoriesRes.error.message);
  if (collectionsRes.error) throw new Error(collectionsRes.error.message);
  if (productsRes.error) throw new Error(productsRes.error.message);

  const products = (productsRes.data || []) as Product[];

  return {
    sections: (sectionsRes.data || []) as HomepageSection[],
    banners: (bannersRes.data || []) as PromotionalBanner[],
    categories: (categoriesRes.data || []) as Category[],
    collections: (collectionsRes.data || []) as Collection[],
    allProducts: products,
    featuredProducts: products.filter((p) => p.is_featured).slice(0, 8),
    newArrivals: products.filter((p) => p.is_new_arrival).slice(0, 8),
    bestSellers: products.filter((p) => p.is_best_seller).slice(0, 8),
    publishedHero,
    worldConfig,
  };
}

export interface ProductQueryFilters {
  search?: string;
  categorySlug?: string;
  collectionSlug?: string;
  size?: string;
  color?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: 'newest' | 'price_asc' | 'price_desc' | 'featured';
  page?: number;
  pageSize?: number;
  inStockOnly?: boolean;
}

export async function fetchCatalogProducts(filters: ProductQueryFilters = {}): Promise<{
  products: Product[];
  total: number;
  availableSizes: string[];
  availableColors: Array<{ name: string; hex: string }>;
}> {
  if (!isSupabaseConfigured) {
    return { products: [], total: 0, availableSizes: [], availableColors: [] };
  }

  let query = supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('status', 'published');

  if (filters.search?.trim()) {
    const term = filters.search.trim();
    query = query.or(`name.ilike.%${term}%,description.ilike.%${term}%,sku.ilike.%${term}%`);
  }

  switch (filters.sort) {
    case 'price_asc':
      query = query.order('regular_price', { ascending: true });
      break;
    case 'price_desc':
      query = query.order('regular_price', { ascending: false });
      break;
    case 'featured':
      query = query.order('is_featured', { ascending: false }).order('created_at', { ascending: false });
      break;
    default:
      query = query.order('created_at', { ascending: false });
  }

  const { data, error } = await query;
  if (error) {
    if (isMissingSchemaError(error)) {
      return { products: [], total: 0, availableSizes: [], availableColors: [] };
    }
    throw new Error(error.message);
  }

  let items = (data || []) as Product[];

  // Gather filter facets from active catalog before applying narrow facet selections
  const sizeSet = new Set<string>();
  const colorMap = new Map<string, string>();
  items.forEach((p) => {
    (p.variants || []).forEach((v) => {
      if (v.is_active) {
        sizeSet.add(v.size);
        if (!colorMap.has(v.color_name)) colorMap.set(v.color_name, v.color_hex);
      }
    });
  });

  if (filters.categorySlug) {
    items = items.filter((p) => p.category?.slug === filters.categorySlug);
  }
  if (filters.collectionSlug) {
    items = items.filter((p) => p.collection?.slug === filters.collectionSlug);
  }
  if (filters.size) {
    items = items.filter((p) =>
      (p.variants || []).some((v) => v.is_active && v.size === filters.size && v.stock_quantity > 0)
    );
  }
  if (filters.color) {
    items = items.filter((p) =>
      (p.variants || []).some(
        (v) => v.is_active && v.color_name.toLowerCase() === filters.color!.toLowerCase()
      )
    );
  }
  if (filters.minPrice != null && Number.isFinite(filters.minPrice)) {
    items = items.filter((p) => Number(p.discounted_price ?? p.regular_price) >= filters.minPrice!);
  }
  if (filters.maxPrice != null && Number.isFinite(filters.maxPrice)) {
    items = items.filter((p) => Number(p.discounted_price ?? p.regular_price) <= filters.maxPrice!);
  }
  if (filters.inStockOnly) {
    items = items.filter((p) => (p.variants || []).some((v) => v.is_active && v.stock_quantity > 0));
  }

  // Sort by effective price accurately when sorting by price
  if (filters.sort === 'price_asc') {
    items.sort((a, b) => Number(a.discounted_price ?? a.regular_price) - Number(b.discounted_price ?? b.regular_price));
  } else if (filters.sort === 'price_desc') {
    items.sort((a, b) => Number(b.discounted_price ?? b.regular_price) - Number(a.discounted_price ?? a.regular_price));
  }

  const total = items.length;
  const page = Math.max(1, filters.page || 1);
  const pageSize = filters.pageSize || 12;
  const paged = items.slice((page - 1) * pageSize, page * pageSize);

  return {
    products: paged,
    total,
    availableSizes: Array.from(sizeSet),
    availableColors: Array.from(colorMap.entries()).map(([name, hex]) => ({ name, hex })),
  };
}

export async function fetchVisibleCategoriesAndCollections(): Promise<{
  categories: Category[];
  collections: Collection[];
}> {
  if (!isSupabaseConfigured) return { categories: [], collections: [] };
  const [catRes, colRes] = await Promise.all([
    supabase.from('categories').select('*').eq('is_visible', true).order('sort_order', { ascending: true }),
    supabase.from('collections').select('*').eq('is_visible', true).order('sort_order', { ascending: true }),
  ]);
  if (catRes.error || colRes.error) {
    if (isMissingSchemaError(catRes.error) || isMissingSchemaError(colRes.error)) {
      return { categories: [], collections: [] };
    }
    throw new Error((catRes.error || colRes.error)!.message);
  }
  return {
    categories: (catRes.data || []) as Category[],
    collections: (colRes.data || []) as Collection[],
  };
}

export async function fetchProductBySlug(slug: string): Promise<Product | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error)) return null;
    throw new Error(error.message);
  }
  return data as Product | null;
}

export async function fetchRelatedProducts(product: Product): Promise<Product[]> {
  if (!isSupabaseConfigured) return [];
  let query = supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('status', 'published')
    .neq('id', product.id)
    .limit(4);

  if (product.category_id) {
    query = query.eq('category_id', product.category_id);
  }
  const { data, error } = await query;
  if (error) return [];
  return (data || []) as Product[];
}

export async function fetchLiveVariantsByIds(
  variantIds: string[]
): Promise<Array<ProductVariant & { product: Product }>> {
  if (!isSupabaseConfigured || variantIds.length === 0) return [];
  const { data, error } = await supabase
    .from('product_variants')
    .select(`
      *,
      product:products(
        id, name, slug, regular_price, discounted_price, status,
        images:product_images(url, is_primary, sort_order)
      )
    `)
    .in('id', variantIds);

  if (error) throw new Error(error.message);
  return (data || []) as Array<ProductVariant & { product: Product }>;
}

export async function fetchActiveDeliveryZones(): Promise<DeliveryZone[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('delivery_zones')
    .select('*')
    .eq('is_active', true)
    .order('province', { ascending: true })
    .order('district', { ascending: true });
  if (error) return [];
  return (data || []) as DeliveryZone[];
}

export async function calculateDeliveryQuote(params: {
  province: string;
  district: string;
  municipality: string;
  subtotal: number;
}): Promise<DeliveryQuote> {
  assertConfigured();
  const { data, error } = await supabase.rpc('calculate_delivery_quote', {
    p_province: params.province,
    p_district: params.district,
    p_municipality: params.municipality,
    p_subtotal: params.subtotal,
  });
  if (error) throw new Error(error.message);
  return data as DeliveryQuote;
}

export async function validateDiscountCode(
  code: string,
  subtotal: number
): Promise<DiscountValidationResult> {
  assertConfigured();
  const { data, error } = await supabase.rpc('validate_discount_code', {
    p_code: code,
    p_subtotal: subtotal,
  });
  if (error) throw new Error(error.message);
  return data as DiscountValidationResult;
}

export async function createCodOrder(params: {
  idempotencyKey: string;
  customer: CodCheckoutFormValues;
  items: Array<{ variant_id: string; quantity: number }>;
  discountCode?: string | null;
}): Promise<OrderConfirmationPayload> {
  assertConfigured();
  const { data, error } = await supabase.rpc('create_cod_order', {
    p_idempotency_key: params.idempotencyKey,
    p_customer: params.customer,
    p_items: params.items,
    p_discount_code: params.discountCode?.trim() || null,
  });

  if (error) {
    if (isMissingSchemaError(error)) throw new Error(MISSING_SCHEMA_HELP);
    throw new Error(error.message);
  }
  return data as OrderConfirmationPayload;
}

export async function trackOrder(orderNumber: string, phone: string): Promise<TrackedOrder | null> {
  assertConfigured();
  const { data, error } = await supabase.rpc('track_order', {
    p_order_number: orderNumber.trim(),
    p_phone: phone.trim(),
  });
  if (error) {
    if (isMissingSchemaError(error)) throw new Error(MISSING_SCHEMA_HELP);
    throw new Error(error.message);
  }
  return (data as TrackedOrder | null) ?? null;
}

export async function subscribeNewsletter(email: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase
    .from('newsletter_subscribers')
    .insert({ email: email.trim().toLowerCase() });
  if (error) {
    if (error.code === '23505') {
      throw new Error('This email address is already subscribed.');
    }
    throw new Error(error.message);
  }
}
