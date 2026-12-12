export type AppRole = 'admin' | 'staff' | 'customer';
export type ProductStatus = 'draft' | 'published' | 'archived';
export type InventoryMovementType =
  | 'initial'
  | 'adjustment'
  | 'order_deduction'
  | 'order_cancellation'
  | 'order_return'
  | 'restock';

export type OrderStatus =
  | 'pending_confirmation'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'returned';

export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';
export type DiscountType = 'percentage' | 'fixed';

export type HomepageSectionType =
  | 'hero'
  | 'brand_intro'
  | 'featured_collections'
  | 'new_arrivals'
  | 'best_sellers'
  | 'categories'
  | 'featured_products'
  | 'promo_banner'
  | 'brand_story'
  | 'newsletter'
  | 'custom_editorial';

export type BannerPlacement = 'hero_below' | 'mid_page' | 'catalog_top' | 'pre_footer';

export interface SocialLinks {
  instagram?: string;
  facebook?: string;
  tiktok?: string;
  pinterest?: string;
  youtube?: string;
  x?: string;
}

export interface FooterLinkItem {
  label: string;
  url: string;
  group?: string;
}

export interface SizeGuideRow {
  size: string;
  chest?: string;
  waist?: string;
  hips?: string;
  length?: string;
}

export interface StoreSettings {
  id: number;
  brand_name: string;
  tagline: string;
  logo_url: string | null;
  logo_storage_path: string | null;
  favicon_url: string | null;
  brand_description: string;
  primary_color: string;
  accent_color: string;
  surface_color: string;
  font_display: string;
  font_body: string;
  contact_email: string;
  contact_phone: string;
  store_address: string;
  social_links: SocialLinks;
  currency_code: string;
  currency_symbol: string;
  default_delivery_fee: number;
  free_delivery_threshold: number | null;
  low_stock_threshold: number;
  announcement_enabled: boolean;
  announcement_text: string;
  announcement_link: string;
  return_policy: string;
  privacy_policy: string;
  terms_and_conditions: string;
  delivery_info: string;
  size_guide: SizeGuideRow[];
  newsletter_enabled: boolean;
  footer_links: FooterLinkItem[];
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  image_url: string | null;
  storage_path: string | null;
  is_visible: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Collection {
  id: string;
  name: string;
  slug: string;
  description: string;
  image_url: string | null;
  storage_path: string | null;
  is_visible: boolean;
  is_featured: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface ProductImage {
  id: string;
  product_id: string;
  url: string;
  storage_path: string | null;
  alt_text: string;
  is_primary: boolean;
  sort_order: number;
  created_at: string;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  size: string;
  color_name: string;
  color_hex: string;
  sku: string | null;
  price_override: number | null;
  stock_quantity: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  category_id: string | null;
  collection_id: string | null;
  regular_price: number;
  discounted_price: number | null;
  sku: string | null;
  fabric_details: string;
  care_instructions: string;
  is_featured: boolean;
  is_best_seller: boolean;
  is_new_arrival: boolean;
  status: ProductStatus;
  model_3d_url: string | null;
  model_3d_storage_path: string | null;
  seo_title: string;
  seo_description: string;
  created_at: string;
  updated_at: string;
  category?: Category | null;
  collection?: Collection | null;
  images?: ProductImage[];
  variants?: ProductVariant[];
}

export interface InventoryMovement {
  id: string;
  variant_id: string | null;
  product_id: string | null;
  order_id: string | null;
  quantity_change: number;
  previous_quantity: number;
  new_quantity: number;
  movement_type: InventoryMovementType;
  reason: string;
  performed_by: string | null;
  created_at: string;
  product?: { name: string; slug: string } | null;
  variant?: { size: string; color_name: string; sku: string | null } | null;
}

export interface Customer {
  id: string;
  user_id: string | null;
  full_name: string;
  phone: string;
  alt_phone: string | null;
  email: string | null;
  default_province: string;
  default_district: string;
  default_municipality: string;
  default_ward: string;
  default_street: string;
  total_orders: number;
  total_spent: number;
  created_at: string;
  updated_at: string;
}

export interface DeliveryZone {
  id: string;
  province: string;
  district: string;
  municipality: string;
  delivery_fee: number;
  estimated_days: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DiscountCode {
  id: string;
  code: string;
  description: string;
  discount_type: DiscountType;
  discount_value: number;
  min_order_amount: number;
  max_discount_amount: number | null;
  usage_limit: number | null;
  used_count: number;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name: string;
  product_slug: string;
  product_image_url: string | null;
  sku: string | null;
  size: string;
  color_name: string;
  color_hex: string;
  unit_price: number;
  regular_price: number;
  quantity: number;
  line_total: number;
  created_at: string;
}

export interface OrderStatusHistory {
  id: string;
  order_id: string;
  previous_status: OrderStatus | null;
  new_status: OrderStatus;
  note: string;
  changed_by: string | null;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  idempotency_key: string | null;
  customer_id: string | null;
  user_id: string | null;
  customer_name: string;
  phone: string;
  alt_phone: string | null;
  email: string | null;
  province: string;
  district: string;
  municipality: string;
  ward_number: string;
  street_address: string;
  delivery_instructions: string;
  subtotal: number;
  discount_code_id: string | null;
  discount_code: string | null;
  discount_amount: number;
  delivery_fee: number;
  total_amount: number;
  payment_method: 'COD';
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  inventory_restored: boolean;
  internal_notes: string;
  created_at: string;
  updated_at: string;
  items?: OrderItem[];
  history?: OrderStatusHistory[];
}

export interface HomepageSection {
  id: string;
  section_type: HomepageSectionType;
  title: string;
  subtitle: string;
  description: string;
  image_url: string | null;
  storage_path: string | null;
  cta_text: string;
  cta_link: string;
  secondary_cta_text: string;
  secondary_cta_link: string;
  config: Record<string, unknown>;
  sort_order: number;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface PromotionalBanner {
  id: string;
  title: string;
  subtitle: string;
  badge_text: string;
  image_url: string | null;
  storage_path: string | null;
  cta_text: string;
  cta_link: string;
  placement: BannerPlacement;
  starts_at: string | null;
  expires_at: string | null;
  is_enabled: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface CartItem {
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  imageUrl: string | null;
  size: string;
  colorName: string;
  colorHex: string;
  unitPrice: number;
  regularPrice: number;
  quantity: number;
  maxStock: number;
  available: boolean;
}

export interface DeliveryQuote {
  delivery_fee: number;
  estimated_days: string;
  free_delivery_applied: boolean;
  free_delivery_threshold: number | null;
}

export interface DiscountValidationResult {
  valid: boolean;
  message?: string;
  code?: string;
  discount_type?: DiscountType;
  discount_value?: number;
  discount_amount?: number;
  description?: string;
}

export interface OrderConfirmationPayload {
  idempotent_replay: boolean;
  order_id: string;
  order_number: string;
  order_status: OrderStatus;
  payment_method: 'COD';
  payment_status: PaymentStatus;
  subtotal: number;
  discount_code?: string | null;
  discount_amount: number;
  delivery_fee: number;
  total_amount: number;
  customer_name: string;
  phone: string;
  province?: string;
  district?: string;
  municipality?: string;
  ward_number?: string;
  street_address?: string;
  created_at: string;
  items: OrderItem[];
}

export interface TrackedOrder {
  order_number: string;
  order_status: OrderStatus;
  payment_method: 'COD';
  payment_status: PaymentStatus;
  customer_name: string;
  province: string;
  district: string;
  municipality: string;
  ward_number: string;
  street_address: string;
  subtotal: number;
  discount_code: string | null;
  discount_amount: number;
  delivery_fee: number;
  total_amount: number;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
  history: Array<{
    id: string;
    previous_status: OrderStatus | null;
    new_status: OrderStatus;
    note: string;
    created_at: string;
  }>;
}

export interface DashboardMetrics {
  total_orders: number;
  completed_revenue: number;
  pending_orders: number;
  confirmed_orders: number;
  delivered_orders: number;
  cancelled_orders: number;
  total_products: number;
  low_stock_variants: number;
  out_of_stock_variants: number;
  low_stock_threshold: number;
  total_customers: number;
  sales_series: Array<{
    date: string;
    orders: number;
    revenue: number;
  }>;
  best_sellers: Array<{
    product_id: string | null;
    product_name: string;
    product_slug: string;
    image_url: string | null;
    units_sold: number;
    gross_revenue: number;
  }>;
  recent_orders: Array<{
    id: string;
    order_number: string;
    customer_name: string;
    phone: string;
    total_amount: number;
    order_status: OrderStatus;
    payment_status: PaymentStatus;
    created_at: string;
  }>;
}

// -----------------------------------------------------------------------------
// Immersive 3D World & AI Image-to-3D Hero Studio Types
// -----------------------------------------------------------------------------
export type HeroGenerationStatus =
  | 'pending'
  | 'queued'
  | 'processing'
  | 'succeeded'
  | 'failed'
  | 'cancelled';

export type HeroAiProvider = 'tripo' | 'meshy' | 'custom_upload';

export type HeroPlacementZone =
  | 'entrance_centerpiece'
  | 'showroom_rotunda'
  | 'collection_focal';

export type AmbientLightingPreset =
  | 'parisian_daylight'
  | 'golden_hour'
  | 'evening_runway'
  | 'gallery_minimal';

export interface HeroReferenceImage {
  angle: 'back' | 'left' | 'right' | 'detail';
  url: string;
  storage_path?: string | null;
}

export interface Hero3DAsset {
  id: string;
  title: string;
  prompt_notes: string;
  provider: HeroAiProvider;
  provider_task_id: string | null;
  provider_config: Record<string, unknown>;
  source_image_url: string;
  source_image_storage_path: string | null;
  reference_images: HeroReferenceImage[];
  model_url: string | null;
  model_storage_path: string | null;
  thumbnail_url: string | null;
  status: HeroGenerationStatus;
  progress: number;
  error_message: string | null;
  reconstruction_notes: string;
  placement_zone: HeroPlacementZone;
  scale_multiplier: number;
  rotation_y_deg: number;
  elevation_offset: number;
  is_approved: boolean;
  is_published: boolean;
  published_at: string | null;
  version_number: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface LookbookSlide {
  id: string;
  title: string;
  caption: string;
  image_url: string;
  storage_path?: string | null;
  cta_link?: string;
}

export interface WorldSceneConfig {
  id: number;
  entrance_enabled: boolean;
  showroom_enabled: boolean;
  collections_wing_enabled: boolean;
  editorial_salon_enabled: boolean;
  lookbook_gallery_enabled: boolean;
  ambient_lighting_preset: AmbientLightingPreset;
  camera_scroll_speed: number;
  entrance_headline: string;
  entrance_subtitle: string;
  entrance_cta_text: string;
  entrance_cta_link: string;
  showroom_title: string;
  showroom_description: string;
  editorial_title: string;
  editorial_subtitle: string;
  editorial_story: string;
  editorial_campaign_image_url: string | null;
  editorial_campaign_storage_path: string | null;
  featured_product_ids: string[];
  collection_display_order: string[];
  lookbook_slides: LookbookSlide[];
  updated_at: string;
}

export interface AiProviderAvailability {
  providers: {
    tripo: boolean;
    meshy: boolean;
  };
  rate_limit_per_hour: number;
}
