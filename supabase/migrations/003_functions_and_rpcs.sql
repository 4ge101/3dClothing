-- =============================================================================
-- 003_functions_and_rpcs.sql — Trusted Server-Side Transactional RPCs
-- All prices, discounts, delivery fees, inventory locks, and status rules
-- are enforced inside PostgreSQL, never trusted from the client.
-- =============================================================================

-- Phone normalization helper (digits only)
CREATE OR REPLACE FUNCTION public.normalize_phone(p_phone TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT regexp_replace(COALESCE(p_phone, ''), '[^0-9]', '', 'g');
$$;

-- -----------------------------------------------------------------------------
-- 1. Delivery Fee Quote (Server-side calculation)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calculate_delivery_quote(
  p_province TEXT,
  p_district TEXT,
  p_municipality TEXT DEFAULT '',
  p_subtotal NUMERIC DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.store_settings%ROWTYPE;
  v_zone public.delivery_zones%ROWTYPE;
  v_fee NUMERIC(12,2);
  v_estimated TEXT := '';
  v_free_applied BOOLEAN := false;
BEGIN
  SELECT * INTO v_settings FROM public.store_settings WHERE id = 1;
  v_fee := COALESCE(v_settings.default_delivery_fee, 0);

  -- Exact municipality match first, then district-wide fallback
  SELECT * INTO v_zone
  FROM public.delivery_zones
  WHERE is_active = true
    AND LOWER(TRIM(province)) = LOWER(TRIM(COALESCE(p_province, '')))
    AND LOWER(TRIM(district)) = LOWER(TRIM(COALESCE(p_district, '')))
    AND (
      LOWER(TRIM(municipality)) = LOWER(TRIM(COALESCE(p_municipality, '')))
      OR municipality = ''
    )
  ORDER BY CASE WHEN municipality <> '' THEN 0 ELSE 1 END
  LIMIT 1;

  IF FOUND THEN
    v_fee := v_zone.delivery_fee;
    v_estimated := COALESCE(v_zone.estimated_days, '');
  END IF;

  IF v_settings.free_delivery_threshold IS NOT NULL
     AND p_subtotal >= v_settings.free_delivery_threshold THEN
    v_fee := 0;
    v_free_applied := true;
  END IF;

  RETURN jsonb_build_object(
    'delivery_fee', v_fee,
    'estimated_days', v_estimated,
    'free_delivery_applied', v_free_applied,
    'free_delivery_threshold', v_settings.free_delivery_threshold
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Discount Code Validation (Read-only quote, does not leak table)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_discount_code(
  p_code TEXT,
  p_subtotal NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dc public.discount_codes%ROWTYPE;
  v_discount NUMERIC(12,2) := 0;
BEGIN
  IF TRIM(COALESCE(p_code, '')) = '' THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Please enter a discount code.');
  END IF;

  SELECT * INTO v_dc
  FROM public.discount_codes
  WHERE UPPER(code) = UPPER(TRIM(p_code))
    AND is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Invalid or inactive discount code.');
  END IF;

  IF v_dc.starts_at IS NOT NULL AND v_dc.starts_at > NOW() THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This discount code is not active yet.');
  END IF;

  IF v_dc.expires_at IS NOT NULL AND v_dc.expires_at < NOW() THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This discount code has expired.');
  END IF;

  IF v_dc.usage_limit IS NOT NULL AND v_dc.used_count >= v_dc.usage_limit THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This discount code has reached its usage limit.');
  END IF;

  IF p_subtotal < v_dc.min_order_amount THEN
    RETURN jsonb_build_object(
      'valid', false,
      'message', format('Minimum order amount of %s is required.', v_dc.min_order_amount)
    );
  END IF;

  IF v_dc.discount_type = 'percentage' THEN
    v_discount := ROUND((p_subtotal * v_dc.discount_value) / 100.0, 2);
    IF v_dc.max_discount_amount IS NOT NULL AND v_discount > v_dc.max_discount_amount THEN
      v_discount := v_dc.max_discount_amount;
    END IF;
  ELSE
    v_discount := LEAST(v_dc.discount_value, p_subtotal);
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'code', v_dc.code,
    'discount_type', v_dc.discount_type,
    'discount_value', v_dc.discount_value,
    'discount_amount', v_discount,
    'description', v_dc.description
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Atomic Cash on Delivery Order Creation (Concurrency & Idempotency Safe)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_cod_order(
  p_idempotency_key TEXT,
  p_customer JSONB,
  p_items JSONB,
  p_discount_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.orders%ROWTYPE;
  v_existing_items JSONB;
  v_full_name TEXT;
  v_phone TEXT;
  v_norm_phone TEXT;
  v_alt_phone TEXT;
  v_email TEXT;
  v_province TEXT;
  v_district TEXT;
  v_municipality TEXT;
  v_ward TEXT;
  v_street TEXT;
  v_instructions TEXT;
  v_item RECORD;
  v_variant public.product_variants%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_primary_img TEXT;
  v_unit_price NUMERIC(12,2);
  v_subtotal NUMERIC(12,2) := 0;
  v_discount_amount NUMERIC(12,2) := 0;
  v_discount_id UUID := NULL;
  v_discount_code_applied TEXT := NULL;
  v_dc public.discount_codes%ROWTYPE;
  v_delivery_quote JSONB;
  v_delivery_fee NUMERIC(12,2) := 0;
  v_total NUMERIC(12,2) := 0;
  v_customer_id UUID;
  v_order_id UUID;
  v_order_number TEXT;
  v_user_id UUID := auth.uid();
  v_created_items JSONB := '[]'::jsonb;
  v_item_count INTEGER := 0;
BEGIN
  -- 1. Idempotency protection against duplicate submissions
  IF NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '') IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.orders
    WHERE idempotency_key = TRIM(p_idempotency_key);

    IF FOUND THEN
      SELECT COALESCE(jsonb_agg(to_jsonb(oi)), '[]'::jsonb)
      INTO v_existing_items
      FROM public.order_items oi
      WHERE oi.order_id = v_existing.id;

      RETURN jsonb_build_object(
        'idempotent_replay', true,
        'order_id', v_existing.id,
        'order_number', v_existing.order_number,
        'order_status', v_existing.order_status,
        'payment_method', v_existing.payment_method,
        'payment_status', v_existing.payment_status,
        'subtotal', v_existing.subtotal,
        'discount_amount', v_existing.discount_amount,
        'delivery_fee', v_existing.delivery_fee,
        'total_amount', v_existing.total_amount,
        'customer_name', v_existing.customer_name,
        'phone', v_existing.phone,
        'created_at', v_existing.created_at,
        'items', v_existing_items
      );
    END IF;
  END IF;

  -- 2. Validate customer payload
  v_full_name := TRIM(COALESCE(p_customer->>'full_name', ''));
  v_phone := TRIM(COALESCE(p_customer->>'phone', ''));
  v_norm_phone := public.normalize_phone(v_phone);
  v_alt_phone := NULLIF(TRIM(COALESCE(p_customer->>'alt_phone', '')), '');
  v_email := NULLIF(TRIM(COALESCE(p_customer->>'email', '')), '');
  v_province := TRIM(COALESCE(p_customer->>'province', ''));
  v_district := TRIM(COALESCE(p_customer->>'district', ''));
  v_municipality := TRIM(COALESCE(p_customer->>'municipality', ''));
  v_ward := TRIM(COALESCE(p_customer->>'ward_number', ''));
  v_street := TRIM(COALESCE(p_customer->>'street_address', ''));
  v_instructions := TRIM(COALESCE(p_customer->>'delivery_instructions', ''));

  IF LENGTH(v_full_name) < 2 THEN
    RAISE EXCEPTION 'Customer full name is required.' USING ERRCODE = 'P0001';
  END IF;
  IF LENGTH(v_norm_phone) < 7 OR LENGTH(v_norm_phone) > 15 THEN
    RAISE EXCEPTION 'A valid phone number (7-15 digits) is required.' USING ERRCODE = 'P0001';
  END IF;
  IF v_province = '' OR v_district = '' OR v_municipality = '' OR v_ward = '' OR LENGTH(v_street) < 3 THEN
    RAISE EXCEPTION 'Complete delivery address (province, district, municipality, ward, and street) is required.' USING ERRCODE = 'P0001';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Your cart is empty.' USING ERRCODE = 'P0001';
  END IF;

  -- 3. Lock and validate all variants in deterministic UUID order (prevents deadlocks)
  CREATE TEMP TABLE IF NOT EXISTS _order_lines_stage (
    variant_id UUID,
    product_id UUID,
    product_name TEXT,
    product_slug TEXT,
    product_image_url TEXT,
    sku TEXT,
    size TEXT,
    color_name TEXT,
    color_hex TEXT,
    unit_price NUMERIC(12,2),
    regular_price NUMERIC(12,2),
    quantity INTEGER,
    line_total NUMERIC(12,2),
    prev_stock INTEGER
  ) ON COMMIT DROP;
  TRUNCATE _order_lines_stage;

  FOR v_item IN
    SELECT
      (elem->>'variant_id')::UUID AS variant_id,
      SUM((elem->>'quantity')::INTEGER)::INTEGER AS quantity
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY (elem->>'variant_id')::UUID
    ORDER BY (elem->>'variant_id')::UUID ASC
  LOOP
    v_item_count := v_item_count + 1;
    IF v_item.quantity IS NULL OR v_item.quantity <= 0 OR v_item.quantity > 50 THEN
      RAISE EXCEPTION 'Invalid item quantity requested.' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_variant
    FROM public.product_variants
    WHERE id = v_item.variant_id
    FOR UPDATE;

    IF NOT FOUND OR v_variant.is_active = false THEN
      RAISE EXCEPTION 'One of the selected product variants is no longer available.' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = v_variant.product_id;

    IF NOT FOUND OR v_product.status <> 'published' THEN
      RAISE EXCEPTION 'Product "%" is currently unavailable.', COALESCE(v_product.name, 'Unknown') USING ERRCODE = 'P0001';
    END IF;

    IF v_variant.stock_quantity < v_item.quantity THEN
      RAISE EXCEPTION 'Insufficient stock for % (% / %). Only % left.',
        v_product.name, v_variant.size, v_variant.color_name, v_variant.stock_quantity
        USING ERRCODE = 'P0001';
    END IF;

    SELECT url INTO v_primary_img
    FROM public.product_images
    WHERE product_id = v_product.id
    ORDER BY is_primary DESC, sort_order ASC
    LIMIT 1;

    -- Authoritative server-side price (never client-supplied)
    v_unit_price := COALESCE(v_variant.price_override, v_product.discounted_price, v_product.regular_price);
    v_subtotal := v_subtotal + (v_unit_price * v_item.quantity);

    INSERT INTO _order_lines_stage VALUES (
      v_variant.id,
      v_product.id,
      v_product.name,
      v_product.slug,
      v_primary_img,
      COALESCE(v_variant.sku, v_product.sku),
      v_variant.size,
      v_variant.color_name,
      v_variant.color_hex,
      v_unit_price,
      v_product.regular_price,
      v_item.quantity,
      v_unit_price * v_item.quantity,
      v_variant.stock_quantity
    );
  END LOOP;

  IF v_item_count = 0 THEN
    RAISE EXCEPTION 'No valid items found in order.' USING ERRCODE = 'P0001';
  END IF;

  -- 4. Validate and lock discount code if supplied
  IF NULLIF(TRIM(COALESCE(p_discount_code, '')), '') IS NOT NULL THEN
    SELECT * INTO v_dc
    FROM public.discount_codes
    WHERE UPPER(code) = UPPER(TRIM(p_discount_code))
      AND is_active = true
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Discount code "%" is invalid or inactive.', p_discount_code USING ERRCODE = 'P0001';
    END IF;
    IF v_dc.starts_at IS NOT NULL AND v_dc.starts_at > NOW() THEN
      RAISE EXCEPTION 'Discount code "%" is not active yet.', v_dc.code USING ERRCODE = 'P0001';
    END IF;
    IF v_dc.expires_at IS NOT NULL AND v_dc.expires_at < NOW() THEN
      RAISE EXCEPTION 'Discount code "%" has expired.', v_dc.code USING ERRCODE = 'P0001';
    END IF;
    IF v_dc.usage_limit IS NOT NULL AND v_dc.used_count >= v_dc.usage_limit THEN
      RAISE EXCEPTION 'Discount code "%" has reached its usage limit.', v_dc.code USING ERRCODE = 'P0001';
    END IF;
    IF v_subtotal < v_dc.min_order_amount THEN
      RAISE EXCEPTION 'Minimum order amount of % is required for code "%".', v_dc.min_order_amount, v_dc.code USING ERRCODE = 'P0001';
    END IF;

    IF v_dc.discount_type = 'percentage' THEN
      v_discount_amount := ROUND((v_subtotal * v_dc.discount_value) / 100.0, 2);
      IF v_dc.max_discount_amount IS NOT NULL AND v_discount_amount > v_dc.max_discount_amount THEN
        v_discount_amount := v_dc.max_discount_amount;
      END IF;
    ELSE
      v_discount_amount := LEAST(v_dc.discount_value, v_subtotal);
    END IF;

    v_discount_id := v_dc.id;
    v_discount_code_applied := v_dc.code;

    UPDATE public.discount_codes
    SET used_count = used_count + 1
    WHERE id = v_dc.id;
  END IF;

  -- 5. Compute authoritative delivery fee
  v_delivery_quote := public.calculate_delivery_quote(
    v_province, v_district, v_municipality, GREATEST(0, v_subtotal - v_discount_amount)
  );
  v_delivery_fee := COALESCE((v_delivery_quote->>'delivery_fee')::NUMERIC(12,2), 0);
  v_total := GREATEST(0, v_subtotal - v_discount_amount) + v_delivery_fee;

  -- 6. Upsert customer record by normalized phone
  INSERT INTO public.customers (
    user_id, full_name, phone, alt_phone, email,
    default_province, default_district, default_municipality, default_ward, default_street,
    total_orders, total_spent
  ) VALUES (
    v_user_id, v_full_name, v_norm_phone, v_alt_phone, v_email,
    v_province, v_district, v_municipality, v_ward, v_street,
    1, v_total
  )
  ON CONFLICT (phone) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    alt_phone = COALESCE(EXCLUDED.alt_phone, public.customers.alt_phone),
    email = COALESCE(EXCLUDED.email, public.customers.email),
    default_province = EXCLUDED.default_province,
    default_district = EXCLUDED.default_district,
    default_municipality = EXCLUDED.default_municipality,
    default_ward = EXCLUDED.default_ward,
    default_street = EXCLUDED.default_street,
    total_orders = public.customers.total_orders + 1,
    total_spent = public.customers.total_spent + v_total
  RETURNING id INTO v_customer_id;

  -- 7. Generate unique order number & create order
  v_order_number := 'ORD-' || to_char(NOW(), 'YYYYMMDD') || '-' || UPPER(substr(encode(gen_random_bytes(4), 'hex'), 1, 6));

  INSERT INTO public.orders (
    order_number, idempotency_key, customer_id, user_id,
    customer_name, phone, alt_phone, email,
    province, district, municipality, ward_number, street_address, delivery_instructions,
    subtotal, discount_code_id, discount_code, discount_amount, delivery_fee, total_amount,
    payment_method, payment_status, order_status
  ) VALUES (
    v_order_number, NULLIF(TRIM(COALESCE(p_idempotency_key, '')), ''), v_customer_id, v_user_id,
    v_full_name, v_norm_phone, v_alt_phone, v_email,
    v_province, v_district, v_municipality, v_ward, v_street, v_instructions,
    v_subtotal, v_discount_id, v_discount_code_applied, v_discount_amount, v_delivery_fee, v_total,
    'COD', 'unpaid', 'pending_confirmation'
  )
  RETURNING id INTO v_order_id;

  -- 8. Insert order items, deduct inventory, log inventory movements
  INSERT INTO public.order_items (
    order_id, product_id, variant_id, product_name, product_slug, product_image_url,
    sku, size, color_name, color_hex, unit_price, regular_price, quantity, line_total
  )
  SELECT
    v_order_id, product_id, variant_id, product_name, product_slug, product_image_url,
    sku, size, color_name, color_hex, unit_price, regular_price, quantity, line_total
  FROM _order_lines_stage;

  UPDATE public.product_variants pv
  SET stock_quantity = pv.stock_quantity - s.quantity
  FROM _order_lines_stage s
  WHERE pv.id = s.variant_id;

  INSERT INTO public.inventory_movements (
    variant_id, product_id, order_id, quantity_change, previous_quantity, new_quantity,
    movement_type, reason, performed_by
  )
  SELECT
    s.variant_id, s.product_id, v_order_id, -s.quantity, s.prev_stock, s.prev_stock - s.quantity,
    'order_deduction', format('Order %s placed (COD)', v_order_number), v_user_id
  FROM _order_lines_stage s;

  -- 9. Initial status history log
  INSERT INTO public.order_status_history (order_id, previous_status, new_status, note, changed_by)
  VALUES (v_order_id, NULL, 'pending_confirmation', 'Cash on Delivery order placed by customer.', v_user_id);

  SELECT COALESCE(jsonb_agg(to_jsonb(oi)), '[]'::jsonb)
  INTO v_created_items
  FROM public.order_items oi
  WHERE oi.order_id = v_order_id;

  RETURN jsonb_build_object(
    'idempotent_replay', false,
    'order_id', v_order_id,
    'order_number', v_order_number,
    'order_status', 'pending_confirmation',
    'payment_method', 'COD',
    'payment_status', 'unpaid',
    'subtotal', v_subtotal,
    'discount_code', v_discount_code_applied,
    'discount_amount', v_discount_amount,
    'delivery_fee', v_delivery_fee,
    'total_amount', v_total,
    'customer_name', v_full_name,
    'phone', v_norm_phone,
    'province', v_province,
    'district', v_district,
    'municipality', v_municipality,
    'ward_number', v_ward,
    'street_address', v_street,
    'created_at', NOW(),
    'items', v_created_items
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Protected Order Tracking (Requires BOTH Order Number + Phone Number)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.track_order(
  p_order_number TEXT,
  p_phone TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_norm_phone TEXT;
  v_items JSONB;
  v_history JSONB;
BEGIN
  v_norm_phone := public.normalize_phone(p_phone);
  IF TRIM(COALESCE(p_order_number, '')) = '' OR LENGTH(v_norm_phone) < 7 THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE UPPER(order_number) = UPPER(TRIM(p_order_number))
    AND (
      public.normalize_phone(phone) = v_norm_phone
      OR public.normalize_phone(COALESCE(alt_phone, '')) = v_norm_phone
    )
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', oi.id,
    'product_name', oi.product_name,
    'product_slug', oi.product_slug,
    'product_image_url', oi.product_image_url,
    'size', oi.size,
    'color_name', oi.color_name,
    'color_hex', oi.color_hex,
    'unit_price', oi.unit_price,
    'quantity', oi.quantity,
    'line_total', oi.line_total
  )), '[]'::jsonb)
  INTO v_items
  FROM public.order_items oi
  WHERE oi.order_id = v_order.id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', h.id,
    'previous_status', h.previous_status,
    'new_status', h.new_status,
    'note', h.note,
    'created_at', h.created_at
  ) ORDER BY h.created_at ASC), '[]'::jsonb)
  INTO v_history
  FROM public.order_status_history h
  WHERE h.order_id = v_order.id;

  RETURN jsonb_build_object(
    'order_number', v_order.order_number,
    'order_status', v_order.order_status,
    'payment_method', v_order.payment_method,
    'payment_status', v_order.payment_status,
    'customer_name', v_order.customer_name,
    'province', v_order.province,
    'district', v_order.district,
    'municipality', v_order.municipality,
    'ward_number', v_order.ward_number,
    'street_address', v_order.street_address,
    'subtotal', v_order.subtotal,
    'discount_code', v_order.discount_code,
    'discount_amount', v_order.discount_amount,
    'delivery_fee', v_order.delivery_fee,
    'total_amount', v_order.total_amount,
    'created_at', v_order.created_at,
    'updated_at', v_order.updated_at,
    'items', v_items,
    'history', v_history
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Admin Update Order Status (Atomic Inventory Restoration on Cancel/Return)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_order_status(
  p_order_id UUID,
  p_new_status public.order_status,
  p_payment_status public.payment_status DEFAULT NULL,
  p_note TEXT DEFAULT '',
  p_internal_notes TEXT DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_prev_status public.order_status;
  v_item RECORD;
  v_variant public.product_variants%ROWTYPE;
  v_movement_type public.inventory_movement_type;
  v_should_restore BOOLEAN := false;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Administrator role required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.' USING ERRCODE = 'P0002';
  END IF;

  v_prev_status := v_order.order_status;

  IF p_new_status IN ('cancelled', 'returned') AND v_order.inventory_restored = false THEN
    v_should_restore := true;
    v_movement_type := CASE
      WHEN p_new_status = 'cancelled' THEN 'order_cancellation'::public.inventory_movement_type
      ELSE 'order_return'::public.inventory_movement_type
    END;

    FOR v_item IN
      SELECT * FROM public.order_items
      WHERE order_id = v_order.id AND variant_id IS NOT NULL
      ORDER BY variant_id ASC
    LOOP
      SELECT * INTO v_variant
      FROM public.product_variants
      WHERE id = v_item.variant_id
      FOR UPDATE;

      IF FOUND THEN
        UPDATE public.product_variants
        SET stock_quantity = stock_quantity + v_item.quantity
        WHERE id = v_variant.id;

        INSERT INTO public.inventory_movements (
          variant_id, product_id, order_id,
          quantity_change, previous_quantity, new_quantity,
          movement_type, reason, performed_by
        ) VALUES (
          v_variant.id, v_variant.product_id, v_order.id,
          v_item.quantity, v_variant.stock_quantity, v_variant.stock_quantity + v_item.quantity,
          v_movement_type,
          COALESCE(NULLIF(TRIM(p_note), ''), format('Order %s marked as %s', v_order.order_number, p_new_status)),
          auth.uid()
        );
      END IF;
    END LOOP;
  END IF;

  UPDATE public.orders
  SET
    order_status = p_new_status,
    payment_status = COALESCE(p_payment_status, payment_status),
    inventory_restored = CASE WHEN v_should_restore THEN true ELSE inventory_restored END,
    internal_notes = COALESCE(p_internal_notes, internal_notes)
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  IF v_prev_status IS DISTINCT FROM p_new_status OR TRIM(COALESCE(p_note, '')) <> '' THEN
    INSERT INTO public.order_status_history (order_id, previous_status, new_status, note, changed_by)
    VALUES (
      v_order.id,
      v_prev_status,
      p_new_status,
      TRIM(COALESCE(p_note, '')),
      auth.uid()
    );
  END IF;

  IF v_order.customer_id IS NOT NULL THEN
    UPDATE public.customers c
    SET
      total_orders = (SELECT COUNT(*) FROM public.orders o WHERE o.customer_id = c.id AND o.order_status NOT IN ('cancelled')),
      total_spent = COALESCE((SELECT SUM(o.total_amount) FROM public.orders o WHERE o.customer_id = c.id AND o.order_status NOT IN ('cancelled', 'returned')), 0)
    WHERE c.id = v_order.customer_id;
  END IF;

  RETURN v_order;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Admin Inventory Adjustment (Prevents negative stock, logs movement)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_adjust_inventory(
  p_variant_id UUID,
  p_quantity_change INTEGER,
  p_movement_type public.inventory_movement_type DEFAULT 'adjustment',
  p_reason TEXT DEFAULT ''
)
RETURNS public.product_variants
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_variant public.product_variants%ROWTYPE;
  v_new_qty INTEGER;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Administrator role required.' USING ERRCODE = '42501';
  END IF;

  IF p_quantity_change = 0 THEN
    RAISE EXCEPTION 'Quantity change must be non-zero.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_variant
  FROM public.product_variants
  WHERE id = p_variant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Variant not found.' USING ERRCODE = 'P0002';
  END IF;

  v_new_qty := v_variant.stock_quantity + p_quantity_change;
  IF v_new_qty < 0 THEN
    RAISE EXCEPTION 'Stock cannot become negative. Current stock is %.', v_variant.stock_quantity USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.product_variants
  SET stock_quantity = v_new_qty
  WHERE id = v_variant.id
  RETURNING * INTO v_variant;

  INSERT INTO public.inventory_movements (
    variant_id, product_id, quantity_change, previous_quantity, new_quantity,
    movement_type, reason, performed_by
  ) VALUES (
    v_variant.id, v_variant.product_id, p_quantity_change,
    v_new_qty - p_quantity_change, v_new_qty,
    p_movement_type, COALESCE(NULLIF(TRIM(p_reason), ''), 'Manual stock adjustment'), auth.uid()
  );

  RETURN v_variant;
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. Live Admin Dashboard Analytics (100% Real Aggregated DB Metrics)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_metrics(p_days INTEGER DEFAULT 30)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_low_threshold INTEGER;
  v_total_orders BIGINT;
  v_completed_revenue NUMERIC(12,2);
  v_pending_orders BIGINT;
  v_confirmed_orders BIGINT;
  v_delivered_orders BIGINT;
  v_cancelled_orders BIGINT;
  v_total_products BIGINT;
  v_low_stock_variants BIGINT;
  v_out_of_stock_variants BIGINT;
  v_total_customers BIGINT;
  v_sales_series JSONB;
  v_best_sellers JSONB;
  v_recent_orders JSONB;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Administrator role required.' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(low_stock_threshold, 5) INTO v_low_threshold FROM public.store_settings WHERE id = 1;

  SELECT
    COUNT(*),
    COALESCE(SUM(CASE WHEN order_status = 'delivered' AND payment_status = 'paid' THEN total_amount ELSE 0 END), 0),
    COUNT(*) FILTER (WHERE order_status = 'pending_confirmation'),
    COUNT(*) FILTER (WHERE order_status = 'confirmed'),
    COUNT(*) FILTER (WHERE order_status = 'delivered'),
    COUNT(*) FILTER (WHERE order_status = 'cancelled')
  INTO
    v_total_orders,
    v_completed_revenue,
    v_pending_orders,
    v_confirmed_orders,
    v_delivered_orders,
    v_cancelled_orders
  FROM public.orders;

  SELECT COUNT(*) INTO v_total_products FROM public.products WHERE status <> 'archived';
  SELECT COUNT(*) INTO v_low_stock_variants FROM public.product_variants WHERE is_active = true AND stock_quantity > 0 AND stock_quantity <= v_low_threshold;
  SELECT COUNT(*) INTO v_out_of_stock_variants FROM public.product_variants WHERE is_active = true AND stock_quantity = 0;
  SELECT COUNT(*) INTO v_total_customers FROM public.customers;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'date', d.day::DATE,
    'orders', COALESCE(agg.cnt, 0),
    'revenue', COALESCE(agg.rev, 0)
  ) ORDER BY d.day ASC), '[]'::jsonb)
  INTO v_sales_series
  FROM generate_series(
    DATE_TRUNC('day', NOW()) - ((GREATEST(1, LEAST(p_days, 365)) - 1) || ' days')::INTERVAL,
    DATE_TRUNC('day', NOW()),
    '1 day'::INTERVAL
  ) AS d(day)
  LEFT JOIN (
    SELECT
      DATE_TRUNC('day', created_at) AS day,
      COUNT(*) AS cnt,
      SUM(CASE WHEN order_status NOT IN ('cancelled', 'returned') THEN total_amount ELSE 0 END) AS rev
    FROM public.orders
    WHERE created_at >= DATE_TRUNC('day', NOW()) - (GREATEST(1, LEAST(p_days, 365)) || ' days')::INTERVAL
    GROUP BY 1
  ) agg ON agg.day = d.day;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_best_sellers
  FROM (
    SELECT
      oi.product_id,
      oi.product_name,
      oi.product_slug,
      MAX(oi.product_image_url) AS image_url,
      SUM(oi.quantity)::INTEGER AS units_sold,
      SUM(oi.line_total)::NUMERIC(12,2) AS gross_revenue
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    WHERE o.order_status NOT IN ('cancelled', 'returned')
    GROUP BY oi.product_id, oi.product_name, oi.product_slug
    ORDER BY units_sold DESC, gross_revenue DESC
    LIMIT 6
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  INTO v_recent_orders
  FROM (
    SELECT
      id, order_number, customer_name, phone, total_amount,
      order_status, payment_status, created_at
    FROM public.orders
    ORDER BY created_at DESC
    LIMIT 8
  ) r;

  RETURN jsonb_build_object(
    'total_orders', v_total_orders,
    'completed_revenue', v_completed_revenue,
    'pending_orders', v_pending_orders,
    'confirmed_orders', v_confirmed_orders,
    'delivered_orders', v_delivered_orders,
    'cancelled_orders', v_cancelled_orders,
    'total_products', v_total_products,
    'low_stock_variants', v_low_stock_variants,
    'out_of_stock_variants', v_out_of_stock_variants,
    'low_stock_threshold', v_low_threshold,
    'total_customers', v_total_customers,
    'sales_series', v_sales_series,
    'best_sellers', v_best_sellers,
    'recent_orders', v_recent_orders
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 9. One-Time First-Admin Self-Setup (Locked Forever Once First Admin Exists)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_any_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.claim_first_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first to claim initial administrator access.' USING ERRCODE = '42501';
  END IF;

  -- Serialize concurrent first-admin claims safely
  LOCK TABLE public.user_roles IN SHARE ROW EXCLUSIVE MODE;

  IF EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    RAISE EXCEPTION 'An administrator already exists for this store.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_uid, 'admin')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN true;
END;
$$;

-- Grant explicit RPC execute privileges
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_any_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_first_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_delivery_quote(TEXT, TEXT, TEXT, NUMERIC) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_discount_code(TEXT, NUMERIC) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_cod_order(TEXT, JSONB, JSONB, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.track_order(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_order_status(UUID, public.order_status, public.payment_status, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_inventory(UUID, INTEGER, public.inventory_movement_type, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_metrics(INTEGER) TO authenticated;
