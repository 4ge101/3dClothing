import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  Category,
  Collection,
  Customer,
  DashboardMetrics,
  DeliveryZone,
  DiscountCode,
  HomepageSection,
  InventoryMovement,
  InventoryMovementType,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductImage,
  ProductVariant,
  PromotionalBanner,
  StoreSettings,
} from '@/types/database';
import { deleteStoreMedia } from './storageService';

function assertConfigured() {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.');
  }
}

// -----------------------------------------------------------------------------
// Dashboard Overview Metrics
// -----------------------------------------------------------------------------
export async function fetchDashboardMetrics(days = 30): Promise<DashboardMetrics> {
  assertConfigured();
  const { data, error } = await supabase.rpc('get_admin_dashboard_metrics', { p_days: days });
  if (error) throw new Error(error.message);
  return data as DashboardMetrics;
}

// -----------------------------------------------------------------------------
// Products, Images, Variants
// -----------------------------------------------------------------------------
export async function adminFetchProducts(filters?: {
  search?: string;
  status?: string;
  categoryId?: string;
}): Promise<Product[]> {
  assertConfigured();
  let query = supabase
    .from('products')
    .select(`
      *,
      category:categories(id, name, slug),
      collection:collections(id, name, slug),
      images:product_images(*),
      variants:product_variants(*)
    `)
    .order('created_at', { ascending: false });

  if (filters?.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }
  if (filters?.categoryId && filters.categoryId !== 'all') {
    query = query.eq('category_id', filters.categoryId);
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim();
    query = query.or(`name.ilike.%${q}%,slug.ilike.%${q}%,sku.ilike.%${q}%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data || []) as Product[];
}

export async function adminFetchProductById(id: string): Promise<Product | null> {
  assertConfigured();
  const { data, error } = await supabase
    .from('products')
    .select(`
      *,
      category:categories(*),
      collection:collections(*),
      images:product_images(*),
      variants:product_variants(*)
    `)
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data as Product | null;
}

export type ProductUpsertInput = Omit<
  Product,
  'id' | 'created_at' | 'updated_at' | 'category' | 'collection' | 'images' | 'variants'
>;

export async function adminCreateProduct(payload: ProductUpsertInput): Promise<Product> {
  assertConfigured();
  const { data, error } = await supabase
    .from('products')
    .insert({
      ...payload,
      sku: payload.sku?.trim() || null,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as Product;
}

export async function adminUpdateProduct(id: string, payload: Partial<ProductUpsertInput>): Promise<Product> {
  assertConfigured();
  const updateBody: Record<string, unknown> = { ...payload };
  if ('sku' in payload) {
    updateBody.sku = payload.sku?.trim() || null;
  }
  const { data, error } = await supabase
    .from('products')
    .update(updateBody)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as Product;
}

export async function adminDeleteProduct(product: Product): Promise<void> {
  assertConfigured();
  const paths = (product.images || []).map((i) => i.storage_path).filter(Boolean) as string[];
  if (product.model_3d_storage_path) paths.push(product.model_3d_storage_path);

  const { error } = await supabase.from('products').delete().eq('id', product.id);
  if (error) throw new Error(error.message);

  await Promise.all(paths.map((p) => deleteStoreMedia(p)));
}

export async function adminAddProductImage(input: {
  product_id: string;
  url: string;
  storage_path: string;
  alt_text?: string;
  is_primary?: boolean;
  sort_order?: number;
}): Promise<ProductImage> {
  assertConfigured();
  if (input.is_primary) {
    await supabase
      .from('product_images')
      .update({ is_primary: false })
      .eq('product_id', input.product_id);
  }
  const { data, error } = await supabase
    .from('product_images')
    .insert({
      product_id: input.product_id,
      url: input.url,
      storage_path: input.storage_path,
      alt_text: input.alt_text || '',
      is_primary: Boolean(input.is_primary),
      sort_order: input.sort_order ?? 0,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as ProductImage;
}

export async function adminSetPrimaryProductImage(productId: string, imageId: string): Promise<void> {
  assertConfigured();
  await supabase.from('product_images').update({ is_primary: false }).eq('product_id', productId);
  const { error } = await supabase
    .from('product_images')
    .update({ is_primary: true })
    .eq('id', imageId);
  if (error) throw new Error(error.message);
}

export async function adminDeleteProductImage(image: ProductImage): Promise<void> {
  assertConfigured();
  const { error } = await supabase.from('product_images').delete().eq('id', image.id);
  if (error) throw new Error(error.message);
  await deleteStoreMedia(image.storage_path);
}

export async function adminUpsertProductVariant(input: {
  id?: string;
  product_id: string;
  size: string;
  color_name: string;
  color_hex: string;
  sku?: string | null;
  price_override?: number | null;
  stock_quantity: number;
  is_active?: boolean;
}): Promise<ProductVariant> {
  assertConfigured();
  const row = {
    product_id: input.product_id,
    size: input.size.trim(),
    color_name: input.color_name.trim(),
    color_hex: input.color_hex.trim() || '#141413',
    sku: input.sku?.trim() || null,
    price_override: input.price_override ?? null,
    stock_quantity: Math.max(0, Math.floor(Number(input.stock_quantity) || 0)),
    is_active: input.is_active ?? true,
  };

  if (input.id) {
    const { data, error } = await supabase
      .from('product_variants')
      .update(row)
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as ProductVariant;
  }

  const { data, error } = await supabase
    .from('product_variants')
    .insert(row)
    .select('*')
    .single();
  if (error) throw new Error(error.message);

  // Record initial inventory movement if stock > 0
  if (row.stock_quantity > 0 && data) {
    await supabase.from('inventory_movements').insert({
      variant_id: data.id,
      product_id: row.product_id,
      quantity_change: row.stock_quantity,
      previous_quantity: 0,
      new_quantity: row.stock_quantity,
      movement_type: 'initial',
      reason: 'Initial variant stock added',
    });
  }

  return data as ProductVariant;
}

export async function adminDeleteProductVariant(variantId: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase.from('product_variants').delete().eq('id', variantId);
  if (error) throw new Error(error.message);
}

// -----------------------------------------------------------------------------
// Orders & Fulfillment
// -----------------------------------------------------------------------------
export async function adminFetchOrders(filters?: {
  search?: string;
  status?: string;
  fromDate?: string;
  toDate?: string;
}): Promise<Order[]> {
  assertConfigured();
  let query = supabase
    .from('orders')
    .select('*, items:order_items(*)')
    .order('created_at', { ascending: false });

  if (filters?.status && filters.status !== 'all') {
    query = query.eq('order_status', filters.status);
  }
  if (filters?.fromDate) {
    query = query.gte('created_at', `${filters.fromDate}T00:00:00.000Z`);
  }
  if (filters?.toDate) {
    query = query.lte('created_at', `${filters.toDate}T23:59:59.999Z`);
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim();
    query = query.or(
      `order_number.ilike.%${q}%,customer_name.ilike.%${q}%,phone.ilike.%${q}%,district.ilike.%${q}%`
    );
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data || []) as Order[];
}

export async function adminFetchOrderById(id: string): Promise<Order | null> {
  assertConfigured();
  const { data, error } = await supabase
    .from('orders')
    .select('*, items:order_items(*), history:order_status_history(*)')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (data?.history) {
    (data.history as Array<{ created_at: string }>).sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
  }
  return data as Order | null;
}

export async function adminUpdateOrderStatus(params: {
  orderId: string;
  newStatus: OrderStatus;
  paymentStatus?: PaymentStatus | null;
  note?: string;
  internalNotes?: string | null;
}): Promise<Order> {
  assertConfigured();
  const { data, error } = await supabase.rpc('admin_update_order_status', {
    p_order_id: params.orderId,
    p_new_status: params.newStatus,
    p_payment_status: params.paymentStatus ?? null,
    p_note: params.note ?? '',
    p_internal_notes: params.internalNotes ?? null,
  });
  if (error) throw new Error(error.message);
  return data as Order;
}

// -----------------------------------------------------------------------------
// Inventory Management
// -----------------------------------------------------------------------------
export interface InventoryVariantRow extends ProductVariant {
  product: {
    id: string;
    name: string;
    slug: string;
    status: string;
    images?: Array<{ url: string; is_primary: boolean }>;
  } | null;
}

export async function adminFetchInventory(): Promise<InventoryVariantRow[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('product_variants')
    .select(`
      *,
      product:products(id, name, slug, status, images:product_images(url, is_primary))
    `)
    .order('stock_quantity', { ascending: true });

  if (error) throw new Error(error.message);
  return (data || []) as InventoryVariantRow[];
}

export async function adminFetchInventoryMovements(limit = 60): Promise<InventoryMovement[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('inventory_movements')
    .select(`
      *,
      product:products(name, slug),
      variant:product_variants(size, color_name, sku)
    `)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data || []) as InventoryMovement[];
}

export async function adminAdjustInventory(params: {
  variantId: string;
  quantityChange: number;
  movementType: InventoryMovementType;
  reason: string;
}): Promise<ProductVariant> {
  assertConfigured();
  const { data, error } = await supabase.rpc('admin_adjust_inventory', {
    p_variant_id: params.variantId,
    p_quantity_change: params.quantityChange,
    p_movement_type: params.movementType,
    p_reason: params.reason,
  });
  if (error) throw new Error(error.message);
  return data as ProductVariant;
}

// -----------------------------------------------------------------------------
// Customers
// -----------------------------------------------------------------------------
export async function adminFetchCustomers(search?: string): Promise<Customer[]> {
  assertConfigured();
  let query = supabase.from('customers').select('*').order('created_at', { ascending: false });
  if (search?.trim()) {
    const q = search.trim();
    query = query.or(`full_name.ilike.%${q}%,phone.ilike.%${q}%,email.ilike.%${q}%,district.ilike.%${q}%`);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data || []) as Customer[];
}

export async function adminFetchCustomerOrders(customerId: string): Promise<Order[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('orders')
    .select('*, items:order_items(*)')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []) as Order[];
}

// -----------------------------------------------------------------------------
// Categories & Collections
// -----------------------------------------------------------------------------
export async function adminFetchCategories(): Promise<Category[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []) as Category[];
}

export async function adminSaveCategory(
  input: Partial<Category> & { name: string; slug: string }
): Promise<Category> {
  assertConfigured();
  const payload = {
    name: input.name.trim(),
    slug: input.slug.trim(),
    description: input.description ?? '',
    image_url: input.image_url ?? null,
    storage_path: input.storage_path ?? null,
    is_visible: input.is_visible ?? true,
    sort_order: input.sort_order ?? 0,
  };
  if (input.id) {
    const { data, error } = await supabase
      .from('categories')
      .update(payload)
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as Category;
  }
  const { data, error } = await supabase.from('categories').insert(payload).select('*').single();
  if (error) throw new Error(error.message);
  return data as Category;
}

export async function adminDeleteCategory(category: Category): Promise<void> {
  assertConfigured();
  const { count } = await supabase
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('category_id', category.id);
  if (count && count > 0) {
    throw new Error(
      `Cannot delete category "${category.name}" while ${count} product(s) are assigned to it. Reassign them first.`
    );
  }
  const { error } = await supabase.from('categories').delete().eq('id', category.id);
  if (error) throw new Error(error.message);
  await deleteStoreMedia(category.storage_path);
}

export async function adminFetchCollections(): Promise<Collection[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('collections')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []) as Collection[];
}

export async function adminSaveCollection(
  input: Partial<Collection> & { name: string; slug: string }
): Promise<Collection> {
  assertConfigured();
  const payload = {
    name: input.name.trim(),
    slug: input.slug.trim(),
    description: input.description ?? '',
    image_url: input.image_url ?? null,
    storage_path: input.storage_path ?? null,
    is_visible: input.is_visible ?? true,
    is_featured: input.is_featured ?? false,
    sort_order: input.sort_order ?? 0,
  };
  if (input.id) {
    const { data, error } = await supabase
      .from('collections')
      .update(payload)
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as Collection;
  }
  const { data, error } = await supabase.from('collections').insert(payload).select('*').single();
  if (error) throw new Error(error.message);
  return data as Collection;
}

export async function adminDeleteCollection(collection: Collection): Promise<void> {
  assertConfigured();
  const { error } = await supabase.from('collections').delete().eq('id', collection.id);
  if (error) throw new Error(error.message);
  await deleteStoreMedia(collection.storage_path);
}

// -----------------------------------------------------------------------------
// Homepage Sections, Promotional Banners, Discount Codes, Delivery Zones
// -----------------------------------------------------------------------------
export async function adminFetchHomepageSections(): Promise<HomepageSection[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('homepage_sections')
    .select('*')
    .order('sort_order', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []) as HomepageSection[];
}

export async function adminSaveHomepageSection(
  input: Partial<HomepageSection> & { section_type: HomepageSection['section_type'] }
): Promise<HomepageSection> {
  assertConfigured();
  const payload = {
    section_type: input.section_type,
    title: input.title ?? '',
    subtitle: input.subtitle ?? '',
    description: input.description ?? '',
    image_url: input.image_url ?? null,
    storage_path: input.storage_path ?? null,
    cta_text: input.cta_text ?? '',
    cta_link: input.cta_link ?? '',
    secondary_cta_text: input.secondary_cta_text ?? '',
    secondary_cta_link: input.secondary_cta_link ?? '',
    config: input.config ?? {},
    sort_order: input.sort_order ?? 0,
    is_enabled: input.is_enabled ?? true,
  };
  if (input.id) {
    const { data, error } = await supabase
      .from('homepage_sections')
      .update(payload)
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as HomepageSection;
  }
  const { data, error } = await supabase.from('homepage_sections').insert(payload).select('*').single();
  if (error) throw new Error(error.message);
  return data as HomepageSection;
}

export async function adminDeleteHomepageSection(section: HomepageSection): Promise<void> {
  assertConfigured();
  const { error } = await supabase.from('homepage_sections').delete().eq('id', section.id);
  if (error) throw new Error(error.message);
  await deleteStoreMedia(section.storage_path);
}

export async function adminReorderHomepageSections(orderedIds: string[]): Promise<void> {
  assertConfigured();
  await Promise.all(
    orderedIds.map((id, idx) =>
      supabase.from('homepage_sections').update({ sort_order: idx }).eq('id', id)
    )
  );
}

export async function adminFetchPromoBanners(): Promise<PromotionalBanner[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('promotional_banners')
    .select('*')
    .order('sort_order', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []) as PromotionalBanner[];
}

export async function adminSavePromoBanner(
  input: Partial<PromotionalBanner> & { title: string }
): Promise<PromotionalBanner> {
  assertConfigured();
  const payload = {
    title: input.title.trim(),
    subtitle: input.subtitle ?? '',
    badge_text: input.badge_text ?? '',
    image_url: input.image_url ?? null,
    storage_path: input.storage_path ?? null,
    cta_text: input.cta_text ?? '',
    cta_link: input.cta_link ?? '',
    placement: input.placement ?? 'mid_page',
    starts_at: input.starts_at || null,
    expires_at: input.expires_at || null,
    is_enabled: input.is_enabled ?? true,
    sort_order: input.sort_order ?? 0,
  };
  if (input.id) {
    const { data, error } = await supabase
      .from('promotional_banners')
      .update(payload)
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as PromotionalBanner;
  }
  const { data, error } = await supabase.from('promotional_banners').insert(payload).select('*').single();
  if (error) throw new Error(error.message);
  return data as PromotionalBanner;
}

export async function adminDeletePromoBanner(banner: PromotionalBanner): Promise<void> {
  assertConfigured();
  const { error } = await supabase.from('promotional_banners').delete().eq('id', banner.id);
  if (error) throw new Error(error.message);
  await deleteStoreMedia(banner.storage_path);
}

export async function adminFetchDiscountCodes(): Promise<DiscountCode[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('discount_codes')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []) as DiscountCode[];
}

export async function adminSaveDiscountCode(
  input: Partial<DiscountCode> & { code: string; discount_value: number }
): Promise<DiscountCode> {
  assertConfigured();
  const payload = {
    code: input.code.trim().toUpperCase(),
    description: input.description ?? '',
    discount_type: input.discount_type ?? 'percentage',
    discount_value: Number(input.discount_value),
    min_order_amount: Number(input.min_order_amount ?? 0),
    max_discount_amount: input.max_discount_amount ? Number(input.max_discount_amount) : null,
    usage_limit: input.usage_limit ? Number(input.usage_limit) : null,
    starts_at: input.starts_at || null,
    expires_at: input.expires_at || null,
    is_active: input.is_active ?? true,
  };
  if (input.id) {
    const { data, error } = await supabase
      .from('discount_codes')
      .update(payload)
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as DiscountCode;
  }
  const { data, error } = await supabase.from('discount_codes').insert(payload).select('*').single();
  if (error) throw new Error(error.message);
  return data as DiscountCode;
}

export async function adminDeleteDiscountCode(id: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase.from('discount_codes').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function adminFetchDeliveryZones(): Promise<DeliveryZone[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('delivery_zones')
    .select('*')
    .order('province', { ascending: true })
    .order('district', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []) as DeliveryZone[];
}

export async function adminSaveDeliveryZone(
  input: Partial<DeliveryZone> & { province: string; district: string; delivery_fee: number }
): Promise<DeliveryZone> {
  assertConfigured();
  const payload = {
    province: input.province.trim(),
    district: input.district.trim(),
    municipality: (input.municipality ?? '').trim(),
    delivery_fee: Number(input.delivery_fee),
    estimated_days: (input.estimated_days ?? '').trim(),
    is_active: input.is_active ?? true,
  };
  if (input.id) {
    const { data, error } = await supabase
      .from('delivery_zones')
      .update(payload)
      .eq('id', input.id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as DeliveryZone;
  }
  const { data, error } = await supabase.from('delivery_zones').insert(payload).select('*').single();
  if (error) throw new Error(error.message);
  return data as DeliveryZone;
}

export async function adminDeleteDeliveryZone(id: string): Promise<void> {
  assertConfigured();
  const { error } = await supabase.from('delivery_zones').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// -----------------------------------------------------------------------------
// Store Settings
// -----------------------------------------------------------------------------
export async function adminUpdateStoreSettings(
  payload: Partial<Omit<StoreSettings, 'id' | 'updated_at'>>
): Promise<StoreSettings> {
  assertConfigured();
  const { data, error } = await supabase
    .from('store_settings')
    .upsert({ id: 1, ...payload }, { onConflict: 'id' })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as StoreSettings;
}
