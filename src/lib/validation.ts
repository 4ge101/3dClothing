import { z } from 'zod';

const phoneRegex = /^[+]?[\d\s()-]{7,18}$/;

export const codCheckoutSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name (at least 2 characters).').max(120),
  phone: z
    .string()
    .trim()
    .regex(phoneRegex, 'Enter a valid phone number (7–15 digits).'),
  alt_phone: z
    .string()
    .trim()
    .refine((v) => v === '' || phoneRegex.test(v), 'Enter a valid alternative phone number.')
    .optional()
    .default(''),
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || z.string().email().safeParse(v).success, 'Enter a valid email address.')
    .optional()
    .default(''),
  province: z.string().trim().min(2, 'Province is required.').max(100),
  district: z.string().trim().min(2, 'District is required.').max(100),
  municipality: z.string().trim().min(2, 'Municipality or city is required.').max(120),
  ward_number: z.string().trim().min(1, 'Ward number is required.').max(20),
  street_address: z.string().trim().min(3, 'Enter street name, tole, or nearby landmark.').max(240),
  delivery_instructions: z.string().trim().max(400).optional().default(''),
});

export type CodCheckoutFormValues = z.infer<typeof codCheckoutSchema>;

export const trackOrderSchema = z.object({
  order_number: z.string().trim().min(4, 'Enter your order number (e.g. ORD-...).'),
  phone: z.string().trim().regex(phoneRegex, 'Enter the phone number used when placing the order.'),
});

export const adminLoginSchema = z.object({
  email: z.string().trim().email('Enter a valid administrator email.'),
  password: z.string().min(6, 'Password is required.'),
});

export const productFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Product name is required.').max(180),
    slug: z
      .string()
      .trim()
      .min(2, 'Unique slug is required.')
      .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens.'),
    description: z.string().trim().default(''),
    category_id: z.string().nullable().default(null),
    collection_id: z.string().nullable().default(null),
    regular_price: z.coerce.number().min(0, 'Regular price must be 0 or greater.'),
    discounted_price: z
      .union([z.coerce.number().min(0), z.literal(''), z.null()])
      .transform((v) => (v === '' || v === null || Number.isNaN(v) ? null : Number(v))),
    sku: z.string().trim().optional().default(''),
    fabric_details: z.string().trim().optional().default(''),
    care_instructions: z.string().trim().optional().default(''),
    is_featured: z.boolean().default(false),
    is_best_seller: z.boolean().default(false),
    is_new_arrival: z.boolean().default(false),
    status: z.enum(['draft', 'published', 'archived']).default('draft'),
    seo_title: z.string().trim().optional().default(''),
    seo_description: z.string().trim().optional().default(''),
  })
  .refine(
    (data) =>
      data.discounted_price === null || data.discounted_price < data.regular_price,
    {
      message: 'Discounted price must be lower than regular price.',
      path: ['discounted_price'],
    }
  );
