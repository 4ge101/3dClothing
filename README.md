# Atelier 3D Clothing E-Commerce Platform & Admin Dashboard

A complete, production-ready 3D clothing brand e-commerce storefront connected to a secure, database-driven Admin Dashboard with Cash on Delivery (COD) checkout, powered by **React + TypeScript + Vite + Tailwind CSS + Three.js / React Three Fiber + Supabase (PostgreSQL, Auth, Storage, RLS, RPCs)**.

Every product, price, variant, stock quantity, image, category, collection, discount, delivery zone, order, customer record, homepage section, promotional banner, and brand setting comes directly from Supabase — with **zero hardcoded business data**.

---

## Architecture Overview

- **Customer Storefront (`/`, `/shop`, `/product/:slug`, `/cart`, `/checkout`, `/order-confirmation/:orderNumber`, `/track-order`, `/policies/:type`)**
  - Lazy-loaded interactive 3D Atelier Garment Hero (`/models/atelier-coat.glb` + woven PBR wool normal/roughness maps) with WebGL detection, low-power DPR scaling, `prefers-reduced-motion` support, WCAG pause/play toggle, and static editorial SVG fallback.
  - Per-product 3D Studio View synced live to the customer's selected color swatch (or an admin-uploaded custom `.glb` garment per product).
  - Full live-database catalog search, category/collection/size/color/price/in-stock filtering, sorting, and pagination.
  - Independent Size × Color variants with live stock validation and strict prevention of unavailable purchases.
  - Complete Cash on Delivery (COD) checkout with structured delivery fields (province, district, municipality/city, ward, street, delivery instructions), server-verified delivery fee calculation (`calculate_delivery_quote`), server-verified discount codes (`validate_discount_code`), atomic inventory deduction (`create_cod_order`), and idempotency key duplicate-submission protection.
  - Protected Order Tracking (`track_order`) requiring both Order Number and Phone Number.
- **Secure Admin Dashboard (`/admin/login`, `/admin/*`)**
  - Backend-enforced role authorization via `public.is_admin()` and Supabase RLS (no public admin registration).
  - Live Business Overview with aggregated database KPIs, real Sales-Over-Time chart, Best-Selling Products, Recent Orders, and First-Run Setup Checklist.
  - Product Manager with multi-image upload to Supabase Storage, primary image selection, custom `.glb` upload, SEO metadata, and batch/individual Size × Color variant matrix editor.
  - Order Management across all 8 statuses (`pending_confirmation` through `delivered`, `cancelled`, `returned`), COD cash collection status (`unpaid`/`paid`/`refunded`), private internal notes, activity timeline, and automatic atomic inventory restoration when cancelling or returning orders.
  - Dedicated Inventory Management with low-stock/out-of-stock filters, stock adjustment modal (prevents negative stock), and full Stock Movement audit ledger.
  - Customer Directory with order totals and per-customer order history modal.
  - Category & Collection Manager with image upload and safe deletion checks.
  - Storefront CMS for Homepage Sections (add/edit/delete/reorder), Promotional Banners, Discount Codes, and Delivery Zones.
  - Dynamic Store Settings for Brand Name, Logo, Favicon, Theme Colors, Typography, Currency, Delivery Rules, Announcement Bar, Size Guide, Footer Links, and Store Policies.

---

## 1. Prerequisites & Installation

```bash
cd atelier-commerce
npm install
```

### Regenerating Sculptural 3D Boutique Assets (Optional)

The optimized PBR 3D boutique assets (`couture_mannequin_coat.glb`, `couture_mannequin_dress.glb`, `boutique_garment_rack.glb`, `arched_atelier_mirror.glb`, `travertine_display_table.glb`, `boutique_shelving_unit.glb`) are pre-generated in `public/models/boutique/`, alongside studio HDRI and museum-grade showroom assets in `public/models/showroom/`. To regenerate them (requires Python 3 + `numpy` + `Pillow`):

```bash
npm run assets:3d
```

---

## 2. Supabase Database & Storage Setup

1. Create a Supabase project at [supabase.com](https://supabase.com).
2. Apply the SQL migrations in order using the Supabase SQL Editor or Supabase CLI (`supabase db push`):
   1. `supabase/migrations/001_schema.sql` — All 18 relational tables, enums, constraints, indexes, and triggers.
   2. `supabase/migrations/002_rls_and_storage.sql` — Row Level Security policies across every table + `store-media` storage bucket and admin upload policies.
   3. `supabase/migrations/003_functions_and_rpcs.sql` — Transactional server-side RPCs (`create_cod_order`, `track_order`, `admin_update_order_status`, `admin_adjust_inventory`, `calculate_delivery_quote`, `validate_discount_code`, `get_admin_dashboard_metrics`).
   4. `supabase/migrations/004_immersive_3d_and_ai_studio.sql` — Connected 3D World configuration (`world_scene_configs`), AI 3D Hero version ledger (`hero_3d_assets`), AI rate limits, 50 MB GLB storage expansion, and atomic publish/rollback RPCs (`admin_publish_hero_3d_asset`, `admin_unpublish_hero_3d_asset`).

### 2b. Deploying AI Image-to-3D Hero Generation (Tripo AI / Meshy AI)

The Admin **3D Hero Studio** (`/admin/hero-studio`) integrates with genuine external Image-to-3D APIs through the secure server-side Edge Function `supabase/functions/generate-3d-hero/index.ts`. Provider API keys are **never** exposed to the browser and generation is **never** simulated.

```bash
supabase functions deploy generate-3d-hero

# Configure one or both server-side AI provider API keys:
supabase secrets set TRIPO_API_KEY="tsk_your_tripo_api_key"
supabase secrets set MESHY_API_KEY="msy_your_meshy_api_key"
```

Administrators can also upload Blender/CLO3D `.glb`/`.gltf` files directly inside **3D Hero Studio** without an external AI key, preview them in the flagship lighting environment, tune scale/rotation/elevation, approve, publish live, and roll back to any previous version.

3. Configure your frontend environment variables:

```bash
cp .env.example .env
```

Edit `.env` with your **public** Supabase keys only:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

> **Security Rule:** NEVER place `SUPABASE_SERVICE_ROLE_KEY` in any `VITE_*` variable or frontend source file.

---

## 3. Secure First-Administrator Setup

There is intentionally **no public admin registration page**. Create your first store administrator using either option below:

### Option A: Server-Side CLI Script (Recommended)

Run locally from your terminal (never commit these environment values):

```bash
SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co" \
SUPABASE_SERVICE_ROLE_KEY="YOUR_SERVICE_ROLE_KEY" \
INITIAL_ADMIN_EMAIL="owner@yourdomain.com" \
INITIAL_ADMIN_PASSWORD="UseAStrongPassword12+Chars!" \
INITIAL_ADMIN_NAME="Store Owner" \
npm run admin:bootstrap
```

### Option B: One-Time Supabase Edge Function

Deploy `supabase/functions/bootstrap-admin/index.ts`, set a high-entropy `BOOTSTRAP_SECRET`, and call it once. Once an administrator exists in `user_roles`, the endpoint permanently locks itself (HTTP 409).

```bash
supabase functions deploy bootstrap-admin
supabase secrets set BOOTSTRAP_SECRET="generate-a-long-random-secret"
curl -X POST "https://YOUR_PROJECT_REF.supabase.co/functions/v1/bootstrap-admin" \
  -H "Content-Type: application/json" \
  -H "x-bootstrap-secret: generate-a-long-random-secret" \
  -d '{"email":"owner@yourdomain.com","password":"UseAStrongPassword12+Chars!","full_name":"Store Owner"}'
```

---

## 4. Running Locally & Automated Tests

```bash
# Development server
npm run dev

# Automated test suite (Vitest + React Testing Library)
npm test

# TypeScript strict check + production bundle
npm run build
npm run preview
```

---

## 5. End-to-End Business Workflow Verification Checklist

After connecting your Supabase project and running `npm run admin:bootstrap`:

1. **Admin Setup & Publishing**
   - Sign in at `/admin/login`.
   - Configure Brand Name, Logo, Currency, Delivery Fee, and Announcement Bar in `/admin/settings`.
   - Create a Category & Collection in `/admin/categories`.
   - Create a Product in `/admin/products/new`, upload multiple images, generate Size × Color variants with stock, and set status to **Published**.
   - Add Homepage Sections & Delivery Zones in `/admin/homepage`.
   - Verify the product and settings appear immediately on `/` and `/shop`.
2. **Customer COD Workflow**
   - Browse `/shop`, test search/size/color/price filters, open `/product/:slug`, toggle **3D Studio View**, select size & color, add to bag.
   - Update quantity in Cart, proceed to `/checkout`, fill in full delivery details, test a discount code (if created), and confirm the **Cash on Delivery** order.
   - Verify confirmation receipt at `/order-confirmation/:orderNumber`, then track the order at `/track-order` using order number + phone number.
   - Verify tracking rejects a mismatched phone number.
3. **Admin Order Fulfillment & Inventory Audit**
   - Open the new order in `/admin/orders`, verify variant stock was deducted in `/admin/inventory`.
   - Progress order status (`Confirmed` → `Processing` → `Shipped` → `Out for Delivery` → `Delivered`) and mark COD payment as **Paid**.
   - Confirm `/admin` Overview updates Completed Revenue and Best-Selling Products live.
   - Test cancelling/returning a separate test order and verify stock is restored automatically in Inventory Movement History.

---

## 6. Deployment

Deploy the static Vite build (`dist/`) to Vercel, Netlify, Cloudflare Pages, or Firebase Hosting:
- Build command: `npm run build`
- Output directory: `dist`
- SPA Rewrite: route all paths (`/*`) to `/index.html`
- Environment variables: set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your hosting provider's dashboard.
