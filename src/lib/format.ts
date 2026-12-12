import type { OrderStatus, PaymentStatus, Product, ProductVariant } from '@/types/database';

export function formatMoney(amount: number | string | null | undefined, currencySymbol = 'Rs.'): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return `${currencySymbol} 0`;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num);
  return `${currencySymbol} ${formatted}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function getEffectivePrice(product: Pick<Product, 'regular_price' | 'discounted_price'>, variant?: Pick<ProductVariant, 'price_override'> | null): number {
  if (variant?.price_override != null) return Number(variant.price_override);
  if (product.discounted_price != null && Number(product.discounted_price) < Number(product.regular_price)) {
    return Number(product.discounted_price);
  }
  return Number(product.regular_price);
}

export function getPrimaryImage(product: Pick<Product, 'images'>): string | null {
  const imgs = product.images;
  if (!imgs || imgs.length === 0) return null;
  const primary = imgs.find((i) => i.is_primary) || [...imgs].sort((a, b) => a.sort_order - b.sort_order)[0];
  return primary?.url || null;
}

export function getTotalStock(product: Pick<Product, 'variants'>): number {
  if (!product.variants || product.variants.length === 0) return 0;
  return product.variants
    .filter((v) => v.is_active)
    .reduce((sum, v) => sum + Math.max(0, Number(v.stock_quantity)), 0);
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; tone: string; stepIndex: number }
> = {
  pending_confirmation: {
    label: 'Pending Confirmation',
    tone: 'bg-amber-50 text-amber-900 border-amber-200',
    stepIndex: 0,
  },
  confirmed: {
    label: 'Confirmed',
    tone: 'bg-sky-50 text-sky-900 border-sky-200',
    stepIndex: 1,
  },
  processing: {
    label: 'Processing',
    tone: 'bg-indigo-50 text-indigo-900 border-indigo-200',
    stepIndex: 2,
  },
  shipped: {
    label: 'Shipped',
    tone: 'bg-stone text-ink border-hairline',
    stepIndex: 3,
  },
  out_for_delivery: {
    label: 'Out for Delivery',
    tone: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    stepIndex: 4,
  },
  delivered: {
    label: 'Delivered',
    tone: 'bg-emerald-100 text-emerald-950 border-emerald-300',
    stepIndex: 5,
  },
  cancelled: {
    label: 'Cancelled',
    tone: 'bg-red-50 text-red-900 border-red-200',
    stepIndex: -1,
  },
  returned: {
    label: 'Returned',
    tone: 'bg-neutral-100 text-neutral-800 border-neutral-300',
    stepIndex: -1,
  },
};

export const ORDER_STATUS_LIST: OrderStatus[] = [
  'pending_confirmation',
  'confirmed',
  'processing',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'returned',
];

export const PAYMENT_STATUS_META: Record<PaymentStatus, { label: string; tone: string }> = {
  unpaid: { label: 'Unpaid (COD)', tone: 'bg-amber-50 text-amber-900 border-amber-200' },
  paid: { label: 'Paid (Collected)', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  refunded: { label: 'Refunded', tone: 'bg-neutral-100 text-neutral-800 border-neutral-300' },
};

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/svg+xml',
]);

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_MODEL_3D_BYTES = 50 * 1024 * 1024; // 50 MB for textured GLB/GLTF

export function validateUploadFile(file: File, allow3DModel = false): string | null {
  const lower = file.name.toLowerCase();
  const isModel3D =
    lower.endsWith('.glb') ||
    lower.endsWith('.gltf') ||
    file.type === 'model/gltf-binary' ||
    file.type === 'model/gltf+json';

  if (allow3DModel && isModel3D) {
    if (file.size > MAX_MODEL_3D_BYTES) {
      return `3D model "${file.name}" exceeds the 50 MB size limit.`;
    }
    return null;
  }

  if (file.size > MAX_IMAGE_BYTES) {
    return `File "${file.name}" exceeds the 10 MB size limit.`;
  }
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    return `Unsupported file type "${file.type || file.name}". Upload JPEG, PNG, WebP, or AVIF.`;
  }
  return null;
}

export function sanitizeText(value: string): string {
  return value.replace(/[<>]/g, '').trim();
}
