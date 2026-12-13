-- Versioned local schema migration; connection PRAGMAs are enabled by the runner.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  login_identifier TEXT NOT NULL COLLATE NOCASE UNIQUE
    CHECK (length(login_identifier) BETWEEN 1 AND 254),
  password_hash TEXT NOT NULL CHECK (length(password_hash) BETWEEN 20 AND 512),
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'CASHIER')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at INTEGER NOT NULL CHECK (created_at BETWEEN 0 AND 253402300799999)
) STRICT;

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  token_hash BLOB NOT NULL UNIQUE CHECK (length(token_hash) = 32),
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL CHECK (created_at BETWEEN 0 AND 253402300799999),
  expires_at INTEGER NOT NULL
    CHECK (expires_at > created_at AND expires_at <= 253402300799999),
  revoked_at INTEGER
    CHECK (revoked_at BETWEEN created_at AND 253402300799999)
) STRICT;

CREATE INDEX ix_sessions_active_user
  ON sessions(user_id, expires_at) WHERE revoked_at IS NULL;

CREATE TABLE admin_audit (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL CHECK (action IN (
    'USER_CHANGE', 'SESSION_REVOKE', 'SETTINGS_CHANGE',
    'CATEGORY_CHANGE', 'PRODUCT_CHANGE', 'RECIPE_CHANGE',
    'INVENTORY_ITEM_CHANGE', 'INVENTORY_MOVEMENT',
    'INVOICE_VOID', 'MEDIA_REGISTER', 'MEDIA_PUBLISH', 'MEDIA_RETIRE',
    'PAGE_CHANGE', 'PROMOTION_CHANGE'
  )),
  entity_type TEXT NOT NULL CHECK (length(entity_type) BETWEEN 1 AND 40),
  entity_id TEXT NOT NULL CHECK (length(entity_id) BETWEEN 1 AND 128),
  detail_json TEXT NOT NULL DEFAULT '{}'
    CHECK (
      length(detail_json) <= 16000
      AND CASE WHEN json_valid(detail_json) THEN json_type(detail_json) = 'object'
               ELSE 0 END
    ),
  created_at INTEGER NOT NULL CHECK (created_at BETWEEN 0 AND 253402300799999)
) STRICT;

CREATE INDEX ix_audit_time ON admin_audit(created_at, id);
CREATE INDEX ix_audit_entity ON admin_audit(entity_type, entity_id, created_at);

CREATE TABLE store_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  currency_code TEXT NOT NULL DEFAULT 'USD'
    CHECK (currency_code GLOB '[A-Z][A-Z][A-Z]'),
  vat_bps INTEGER NOT NULL DEFAULT 1500 CHECK (vat_bps BETWEEN 0 AND 10000),
  invoice_series TEXT NOT NULL DEFAULT 'R'
    CHECK (
      length(invoice_series) BETWEEN 1 AND 12
      AND invoice_series NOT GLOB '*[^A-Z0-9]*'
    ),
  timezone TEXT NOT NULL DEFAULT 'America/Guayaquil'
    CHECK (timezone = 'America/Guayaquil'),
  updated_by TEXT REFERENCES users(id),
  updated_at INTEGER NOT NULL CHECK (updated_at BETWEEN 0 AND 253402300799999)
) STRICT;

INSERT INTO store_settings (id, updated_at) VALUES (1, 0);

CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 1 AND 120),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 10000)
) STRICT;

CREATE TABLE inventory_items (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE CHECK (length(sku) BETWEEN 1 AND 80),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  unit TEXT NOT NULL CHECK (length(unit) BETWEEN 1 AND 16),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  on_hand_milli INTEGER NOT NULL DEFAULT 0
    CHECK (on_hand_milli BETWEEN 0 AND 1000000000000),
  low_stock_milli INTEGER NOT NULL DEFAULT 0
    CHECK (low_stock_milli BETWEEN 0 AND 1000000000000)
) STRICT;

CREATE TABLE media_assets (
  id TEXT PRIMARY KEY,
  blob_pathname TEXT NOT NULL UNIQUE
    CHECK (
      length(blob_pathname) BETWEEN 12 AND 512
      AND blob_pathname GLOB 'rosinelda/*'
    ),
  content_type TEXT NOT NULL CHECK (content_type IN (
    'image/jpeg', 'image/png', 'image/webp', 'image/avif'
  )),
  size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 5000000),
  state TEXT NOT NULL DEFAULT 'STAGED'
    CHECK (state IN ('STAGED', 'PUBLISHED', 'RETIRED')),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL CHECK (created_at BETWEEN 0 AND 253402300799999),
  published_by TEXT REFERENCES users(id),
  published_at INTEGER CHECK (published_at BETWEEN created_at AND 253402300799999),
  CHECK (
    (state = 'STAGED' AND published_by IS NULL AND published_at IS NULL)
    OR (state = 'PUBLISHED' AND published_by IS NOT NULL AND published_at IS NOT NULL)
    OR (state = 'RETIRED' AND (published_by IS NULL) = (published_at IS NULL))
  )
) STRICT;

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES categories(id),
  image_asset_id TEXT REFERENCES media_assets(id),
  sku TEXT NOT NULL UNIQUE CHECK (length(sku) BETWEEN 1 AND 80),
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 1 AND 120),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 4000),
  price_cents INTEGER NOT NULL CHECK (price_cents BETWEEN 0 AND 100000000),
  sellable INTEGER NOT NULL DEFAULT 0 CHECK (sellable IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 10000)
) STRICT;

CREATE INDEX ix_products_catalog
  ON products(sort_order, id) WHERE sellable = 1;
CREATE INDEX ix_products_category_catalog
  ON products(category_id, sort_order, id) WHERE sellable = 1;
CREATE INDEX ix_products_public_asset
  ON products(image_asset_id) WHERE sellable = 1;

CREATE TABLE recipe_components (
  product_id TEXT NOT NULL REFERENCES products(id),
  component_no INTEGER NOT NULL CHECK (component_no BETWEEN 1 AND 100),
  inventory_item_id TEXT NOT NULL REFERENCES inventory_items(id),
  quantity_milli INTEGER NOT NULL CHECK (quantity_milli BETWEEN 1 AND 100000000),
  PRIMARY KEY (product_id, inventory_item_id),
  UNIQUE (product_id, component_no)
) STRICT;

CREATE INDEX ix_recipe_inventory ON recipe_components(inventory_item_id, product_id);

CREATE TABLE sales (
  id TEXT PRIMARY KEY,
  cashier_user_id TEXT NOT NULL REFERENCES users(id),
  checkout_key TEXT NOT NULL CHECK (length(checkout_key) BETWEEN 16 AND 128),
  checkout_hash BLOB NOT NULL CHECK (length(checkout_hash) = 32),
  first_attempt_no INTEGER NOT NULL DEFAULT 1 CHECK (first_attempt_no = 1),
  created_at INTEGER NOT NULL CHECK (created_at BETWEEN 0 AND 253402300799999),
  customer_kind TEXT NOT NULL CHECK (customer_kind IN ('FINAL', 'FICTITIOUS')),
  customer_name TEXT NOT NULL,
  customer_ref TEXT,
  currency_code TEXT NOT NULL CHECK (currency_code GLOB '[A-Z][A-Z][A-Z]'),
  discount_bps INTEGER NOT NULL CHECK (discount_bps BETWEEN 0 AND 10000),
  vat_bps INTEGER NOT NULL CHECK (vat_bps BETWEEN 0 AND 10000),
  gross_cents INTEGER NOT NULL CHECK (gross_cents BETWEEN 0 AND 1000000000000),
  discount_cents INTEGER NOT NULL CHECK (discount_cents BETWEEN 0 AND gross_cents),
  taxable_cents INTEGER NOT NULL CHECK (taxable_cents = gross_cents - discount_cents),
  vat_cents INTEGER NOT NULL CHECK (vat_cents BETWEEN 0 AND taxable_cents),
  total_cents INTEGER NOT NULL CHECK (total_cents = taxable_cents + vat_cents),
  UNIQUE (cashier_user_id, checkout_key),
  FOREIGN KEY (id, first_attempt_no) REFERENCES payments(sale_id, attempt_no)
    DEFERRABLE INITIALLY DEFERRED,
  CHECK (discount_cents = (gross_cents * discount_bps + 5000) / 10000),
  CHECK (vat_cents = (taxable_cents * vat_bps + 5000) / 10000),
  CHECK (
    (customer_kind = 'FINAL' AND customer_name = 'Consumidor final'
      AND customer_ref IS NULL)
    OR
    (customer_kind = 'FICTITIOUS' AND customer_ref IS NOT NULL
      AND customer_ref GLOB 'DEMO-[0-9][0-9][0-9][0-9][0-9][0-9]'
      AND customer_name = 'Cliente ficticio ' || customer_ref)
  )
) STRICT;

CREATE INDEX ix_sales_cashier_time ON sales(cashier_user_id, created_at, id);

CREATE TABLE sale_lines (
  sale_id TEXT NOT NULL REFERENCES sales(id),
  line_no INTEGER NOT NULL CHECK (line_no BETWEEN 1 AND 100),
  product_id TEXT NOT NULL REFERENCES products(id),
  sku_snapshot TEXT NOT NULL CHECK (length(sku_snapshot) BETWEEN 1 AND 80),
  name_snapshot TEXT NOT NULL CHECK (length(name_snapshot) BETWEEN 1 AND 160),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 10000),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents BETWEEN 0 AND 100000000),
  gross_cents INTEGER NOT NULL CHECK (gross_cents = unit_price_cents * quantity),
  discount_cents INTEGER NOT NULL CHECK (discount_cents BETWEEN 0 AND gross_cents),
  taxable_cents INTEGER NOT NULL CHECK (taxable_cents = gross_cents - discount_cents),
  vat_cents INTEGER NOT NULL CHECK (vat_cents BETWEEN 0 AND taxable_cents),
  total_cents INTEGER NOT NULL CHECK (total_cents = taxable_cents + vat_cents),
  PRIMARY KEY (sale_id, line_no),
  UNIQUE (sale_id, product_id)
) STRICT;

CREATE INDEX ix_sale_lines_product ON sale_lines(product_id, sale_id);

CREATE TABLE sale_consumptions (
  sale_id TEXT NOT NULL,
  line_no INTEGER NOT NULL,
  inventory_item_id TEXT NOT NULL REFERENCES inventory_items(id),
  quantity_milli INTEGER NOT NULL CHECK (quantity_milli BETWEEN 1 AND 1000000000000),
  PRIMARY KEY (sale_id, line_no, inventory_item_id),
  FOREIGN KEY (sale_id, line_no) REFERENCES sale_lines(sale_id, line_no)
) STRICT;

CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL REFERENCES sales(id),
  actor_user_id TEXT NOT NULL REFERENCES users(id),
  attempt_no INTEGER NOT NULL CHECK (attempt_no BETWEEN 1 AND 1000),
  retry_key TEXT CHECK (length(retry_key) BETWEEN 16 AND 128),
  retry_hash BLOB CHECK (length(retry_hash) = 32),
  method TEXT NOT NULL CHECK (method IN ('CASH', 'CARD', 'TRANSFER')),
  status TEXT NOT NULL CHECK (status IN ('APPROVED', 'REJECTED')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 0 AND 2000000000000),
  cash_received_cents INTEGER CHECK (cash_received_cents BETWEEN 0 AND 2000000000000),
  cash_change_cents INTEGER CHECK (cash_change_cents BETWEEN 0 AND 2000000000000),
  transfer_ref TEXT CHECK (
    length(transfer_ref) BETWEEN 8 AND 48
    AND substr(transfer_ref, 1, 4) = 'SIM-'
    AND substr(transfer_ref, 5) NOT GLOB '*[^A-Z0-9]*'
  ),
  decline_code TEXT CHECK (decline_code IN (
    'INSUFFICIENT_CASH', 'SIM_DECLINED', 'SIM_INVALID_REFERENCE'
  )),
  approved_invoice_id TEXT UNIQUE REFERENCES invoices(id)
    DEFERRABLE INITIALLY DEFERRED,
  created_at INTEGER NOT NULL CHECK (created_at BETWEEN 0 AND 253402300799999),
  UNIQUE (sale_id, attempt_no),
  UNIQUE (sale_id, actor_user_id, retry_key),
  UNIQUE (sale_id, approved_invoice_id),
  CHECK (
    (attempt_no = 1 AND retry_key IS NULL AND retry_hash IS NULL)
    OR (attempt_no > 1 AND retry_key IS NOT NULL AND retry_hash IS NOT NULL)
  ),
  CHECK (
    (status = 'APPROVED' AND approved_invoice_id IS NOT NULL AND decline_code IS NULL)
    OR (status = 'REJECTED' AND approved_invoice_id IS NULL AND decline_code IS NOT NULL)
  ),
  CHECK (
    (method = 'CASH' AND cash_received_cents IS NOT NULL AND transfer_ref IS NULL AND (
      (status = 'APPROVED' AND cash_change_cents IS NOT NULL
        AND cash_received_cents >= amount_cents
        AND cash_change_cents = cash_received_cents - amount_cents)
      OR
      (status = 'REJECTED' AND cash_change_cents IS NULL
        AND cash_received_cents < amount_cents AND decline_code = 'INSUFFICIENT_CASH')
    ))
    OR
    (method = 'CARD' AND cash_received_cents IS NULL AND cash_change_cents IS NULL
      AND transfer_ref IS NULL
      AND (decline_code IS NULL OR decline_code = 'SIM_DECLINED'))
    OR
    (method = 'TRANSFER' AND cash_received_cents IS NULL AND cash_change_cents IS NULL
      AND transfer_ref IS NOT NULL
      AND (decline_code IS NULL OR decline_code IN ('SIM_DECLINED', 'SIM_INVALID_REFERENCE')))
  )
) STRICT;

CREATE UNIQUE INDEX ux_payment_one_approval
  ON payments(sale_id) WHERE status = 'APPROVED';
CREATE UNIQUE INDEX ux_payment_approved_transfer_ref
  ON payments(transfer_ref) WHERE status = 'APPROVED' AND method = 'TRANSFER';
CREATE INDEX ix_payment_rejected_time
  ON payments(created_at, id) WHERE status = 'REJECTED';

CREATE TABLE invoice_sequences (
  series TEXT NOT NULL CHECK (
    length(series) BETWEEN 1 AND 12 AND series NOT GLOB '*[^A-Z0-9]*'
  ),
  fiscal_year INTEGER NOT NULL CHECK (fiscal_year BETWEEN 2000 AND 9999),
  last_number INTEGER NOT NULL CHECK (last_number BETWEEN 1 AND 999999999),
  PRIMARY KEY (series, fiscal_year)
) STRICT;

CREATE TABLE invoices (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL UNIQUE REFERENCES sales(id),
  series TEXT NOT NULL,
  fiscal_year INTEGER NOT NULL,
  sequence_number INTEGER NOT NULL CHECK (sequence_number BETWEEN 1 AND 999999999),
  issued_at INTEGER NOT NULL CHECK (issued_at BETWEEN 0 AND 253402300799999),
  customer_kind TEXT NOT NULL CHECK (customer_kind IN ('FINAL', 'FICTITIOUS')),
  customer_name TEXT NOT NULL,
  customer_ref TEXT,
  currency_code TEXT NOT NULL CHECK (currency_code GLOB '[A-Z][A-Z][A-Z]'),
  discount_bps INTEGER NOT NULL CHECK (discount_bps BETWEEN 0 AND 10000),
  vat_bps INTEGER NOT NULL CHECK (vat_bps BETWEEN 0 AND 10000),
  gross_cents INTEGER NOT NULL CHECK (gross_cents BETWEEN 0 AND 1000000000000),
  discount_cents INTEGER NOT NULL CHECK (discount_cents BETWEEN 0 AND gross_cents),
  taxable_cents INTEGER NOT NULL CHECK (taxable_cents = gross_cents - discount_cents),
  vat_cents INTEGER NOT NULL CHECK (vat_cents BETWEEN 0 AND taxable_cents),
  total_cents INTEGER NOT NULL CHECK (total_cents = taxable_cents + vat_cents),
  UNIQUE (series, fiscal_year, sequence_number),
  FOREIGN KEY (series, fiscal_year) REFERENCES invoice_sequences(series, fiscal_year),
  FOREIGN KEY (sale_id, id) REFERENCES payments(sale_id, approved_invoice_id),
  CHECK (discount_cents = (gross_cents * discount_bps + 5000) / 10000),
  CHECK (vat_cents = (taxable_cents * vat_bps + 5000) / 10000)
) STRICT;

CREATE INDEX ix_invoices_issued ON invoices(issued_at, id);

CREATE TABLE invoice_voids (
  invoice_id TEXT PRIMARY KEY REFERENCES invoices(id),
  actor_user_id TEXT NOT NULL REFERENCES users(id),
  void_key TEXT NOT NULL CHECK (length(void_key) BETWEEN 16 AND 128),
  void_hash BLOB NOT NULL CHECK (length(void_hash) = 32),
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 500),
  voided_at INTEGER NOT NULL CHECK (voided_at BETWEEN 0 AND 253402300799999),
  UNIQUE (actor_user_id, void_key)
) STRICT;

CREATE INDEX ix_invoice_voids_time ON invoice_voids(voided_at, invoice_id);

CREATE TABLE inventory_movements (
  id INTEGER PRIMARY KEY CHECK (id BETWEEN 1 AND 9007199254740991),
  inventory_item_id TEXT NOT NULL REFERENCES inventory_items(id),
  sale_id TEXT,
  line_no INTEGER,
  actor_user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN (
    'OPENING', 'RECEIPT', 'ADJUSTMENT', 'SALE', 'VOID_RETURN'
  )),
  delta_milli INTEGER NOT NULL
    CHECK (delta_milli BETWEEN -1000000000000 AND 1000000000000 AND delta_milli <> 0),
  adjustment_key TEXT CHECK (length(adjustment_key) BETWEEN 16 AND 128),
  adjustment_hash BLOB CHECK (length(adjustment_hash) = 32),
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 500),
  created_at INTEGER NOT NULL CHECK (created_at BETWEEN 0 AND 253402300799999),
  FOREIGN KEY (sale_id, line_no, inventory_item_id)
    REFERENCES sale_consumptions(sale_id, line_no, inventory_item_id),
  UNIQUE (actor_user_id, adjustment_key),
  CHECK (
    (kind IN ('SALE', 'VOID_RETURN')
      AND sale_id IS NOT NULL AND line_no IS NOT NULL
      AND adjustment_key IS NULL AND adjustment_hash IS NULL
      AND ((kind = 'SALE' AND delta_milli < 0) OR
           (kind = 'VOID_RETURN' AND delta_milli > 0)))
    OR
    (kind IN ('OPENING', 'RECEIPT', 'ADJUSTMENT')
      AND sale_id IS NULL AND line_no IS NULL
      AND adjustment_key IS NOT NULL AND adjustment_hash IS NOT NULL
      AND (kind = 'ADJUSTMENT' OR delta_milli > 0))
  )
) STRICT;

CREATE UNIQUE INDEX ux_inventory_opening
  ON inventory_movements(inventory_item_id) WHERE kind = 'OPENING';
CREATE UNIQUE INDEX ux_inventory_sale_or_return
  ON inventory_movements(sale_id, kind, line_no, inventory_item_id)
  WHERE kind IN ('SALE', 'VOID_RETURN');
CREATE INDEX ix_inventory_item_history
  ON inventory_movements(inventory_item_id, created_at, id);

CREATE TABLE site_pages (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 1 AND 120),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
  state TEXT NOT NULL DEFAULT 'DRAFT' CHECK (state IN ('DRAFT', 'PUBLISHED')),
  published_at INTEGER CHECK (published_at BETWEEN 0 AND 253402300799999),
  updated_by TEXT NOT NULL REFERENCES users(id),
  updated_at INTEGER NOT NULL CHECK (updated_at BETWEEN 0 AND 253402300799999),
  CHECK (
    (state = 'DRAFT' AND published_at IS NULL)
    OR (state = 'PUBLISHED' AND published_at IS NOT NULL AND published_at <= updated_at)
  )
) STRICT;

CREATE TABLE site_page_blocks (
  id TEXT PRIMARY KEY,
  page_id TEXT NOT NULL REFERENCES site_pages(id) ON DELETE CASCADE,
  block_key TEXT NOT NULL CHECK (length(block_key) BETWEEN 1 AND 80),
  block_type TEXT NOT NULL CHECK (block_type IN ('HERO', 'TEXT', 'IMAGE', 'PRODUCT_GRID', 'CTA')),
  asset_id TEXT REFERENCES media_assets(id),
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 10000),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  content_json TEXT NOT NULL
    CHECK (
      length(content_json) <= 16000
      AND CASE WHEN json_valid(content_json) THEN json_type(content_json) = 'object'
               ELSE 0 END
    ),
  UNIQUE (page_id, block_key),
  CHECK (block_type <> 'IMAGE' OR asset_id IS NOT NULL),
  CHECK (asset_id IS NULL OR block_type IN ('HERO', 'IMAGE'))
) STRICT;

CREATE INDEX ix_site_blocks_render
  ON site_page_blocks(page_id, sort_order, id) WHERE active = 1;
CREATE INDEX ix_site_blocks_public_asset
  ON site_page_blocks(asset_id, page_id) WHERE active = 1;

CREATE TABLE promotions (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 1 AND 120),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
  body TEXT NOT NULL DEFAULT '' CHECK (length(body) <= 4000),
  hero_asset_id TEXT REFERENCES media_assets(id),
  product_id TEXT REFERENCES products(id),
  state TEXT NOT NULL DEFAULT 'DRAFT' CHECK (state IN ('DRAFT', 'PUBLISHED')),
  starts_at INTEGER NOT NULL CHECK (starts_at BETWEEN 0 AND 253402300799999),
  ends_at INTEGER NOT NULL CHECK (ends_at > starts_at AND ends_at <= 253402300799999),
  priority INTEGER NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 10000),
  updated_by TEXT NOT NULL REFERENCES users(id),
  updated_at INTEGER NOT NULL CHECK (updated_at BETWEEN 0 AND 253402300799999)
) STRICT;

CREATE INDEX ix_promotions_live
  ON promotions(starts_at, ends_at, priority, id) WHERE state = 'PUBLISHED';
CREATE INDEX ix_promotions_public_asset
  ON promotions(hero_asset_id, starts_at, ends_at) WHERE state = 'PUBLISHED';

CREATE TRIGGER product_insert_draft
BEFORE INSERT ON products WHEN NEW.sellable = 1
BEGIN
  SELECT RAISE(ABORT, 'product_must_start_as_draft');
END;

CREATE TRIGGER store_settings_no_delete
BEFORE DELETE ON store_settings
BEGIN
  SELECT RAISE(ABORT, 'store_settings_cannot_be_deleted');
END;

CREATE TRIGGER session_insert_requires_active_user
BEFORE INSERT ON sessions
WHEN NOT EXISTS (
  SELECT 1 FROM users WHERE id = NEW.user_id AND active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'session_requires_active_user');
END;

CREATE TRIGGER product_validate_recipe
BEFORE UPDATE OF sellable ON products WHEN NEW.sellable = 1
BEGIN
  SELECT RAISE(ABORT, 'invalid_product_recipe')
  WHERE NOT EXISTS (
    SELECT 1 FROM recipe_components WHERE product_id = NEW.id
  ) OR EXISTS (
    SELECT 1
    FROM recipe_components r
    JOIN inventory_items i ON i.id = r.inventory_item_id
    WHERE r.product_id = NEW.id AND i.active = 0
  );
END;

CREATE TRIGGER recipe_insert_draft
BEFORE INSERT ON recipe_components
WHEN EXISTS (SELECT 1 FROM products WHERE id = NEW.product_id AND sellable = 1)
BEGIN
  SELECT RAISE(ABORT, 'recipe_edit_requires_draft');
END;

CREATE TRIGGER recipe_update_draft
BEFORE UPDATE ON recipe_components
WHEN EXISTS (
  SELECT 1 FROM products WHERE id IN (OLD.product_id, NEW.product_id) AND sellable = 1
)
BEGIN
  SELECT RAISE(ABORT, 'recipe_edit_requires_draft');
END;

CREATE TRIGGER recipe_delete_draft
BEFORE DELETE ON recipe_components
WHEN EXISTS (SELECT 1 FROM products WHERE id = OLD.product_id AND sellable = 1)
BEGIN
  SELECT RAISE(ABORT, 'recipe_edit_requires_draft');
END;

CREATE TRIGGER inventory_prevent_disable_used_item
BEFORE UPDATE OF active ON inventory_items WHEN NEW.active = 0
BEGIN
  SELECT RAISE(ABORT, 'item_used_by_sellable_product')
  WHERE EXISTS (
    SELECT 1
    FROM recipe_components r JOIN products p ON p.id = r.product_id
    WHERE r.inventory_item_id = OLD.id AND p.sellable = 1
  );
END;

CREATE TRIGGER inventory_insert_zero
BEFORE INSERT ON inventory_items WHEN NEW.on_hand_milli <> 0
BEGIN
  SELECT RAISE(ABORT, 'opening_balance_requires_movement');
END;

CREATE TRIGGER media_start_staged
BEFORE INSERT ON media_assets
WHEN NEW.state <> 'STAGED' OR NOT EXISTS (
  SELECT 1 FROM users WHERE id = NEW.created_by AND role = 'ADMIN' AND active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'media_registration_requires_admin');
END;

CREATE TRIGGER media_publish_admin
BEFORE UPDATE OF state, published_by, published_at ON media_assets
WHEN NEW.state = 'PUBLISHED' AND NOT EXISTS (
  SELECT 1 FROM users WHERE id = NEW.published_by AND role = 'ADMIN' AND active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'media_publication_requires_admin');
END;

CREATE TRIGGER product_public_media_validate
BEFORE UPDATE OF sellable, image_asset_id ON products
WHEN NEW.sellable = 1 AND NEW.image_asset_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM media_assets
    WHERE id = NEW.image_asset_id AND state = 'PUBLISHED'
  )
BEGIN
  SELECT RAISE(ABORT, 'sellable_product_requires_published_media');
END;

CREATE TRIGGER media_prevent_retire_public_asset
BEFORE UPDATE OF state ON media_assets
WHEN OLD.state = 'PUBLISHED' AND NEW.state <> 'PUBLISHED'
  AND (
    EXISTS (
      SELECT 1 FROM products
      WHERE image_asset_id = OLD.id AND sellable = 1
    )
    OR EXISTS (
      SELECT 1
      FROM site_page_blocks b
      JOIN site_pages p ON p.id = b.page_id
      WHERE b.asset_id = OLD.id AND b.active = 1 AND p.state = 'PUBLISHED'
    )
    OR EXISTS (
      SELECT 1 FROM promotions
      WHERE hero_asset_id = OLD.id AND state = 'PUBLISHED'
    )
  )
BEGIN
  SELECT RAISE(ABORT, 'published_media_is_in_use');
END;

CREATE TRIGGER site_page_block_media_validate_insert
BEFORE INSERT ON site_page_blocks
WHEN NEW.active = 1 AND NEW.asset_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM site_pages WHERE id = NEW.page_id AND state = 'PUBLISHED'
  )
  AND NOT EXISTS (
    SELECT 1 FROM media_assets
    WHERE id = NEW.asset_id AND state = 'PUBLISHED'
  )
BEGIN
  SELECT RAISE(ABORT, 'published_page_requires_published_media');
END;

CREATE TRIGGER site_page_block_media_validate_update
BEFORE UPDATE OF active, asset_id, page_id ON site_page_blocks
WHEN NEW.active = 1 AND NEW.asset_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM site_pages WHERE id = NEW.page_id AND state = 'PUBLISHED'
  )
  AND NOT EXISTS (
    SELECT 1 FROM media_assets
    WHERE id = NEW.asset_id AND state = 'PUBLISHED'
  )
BEGIN
  SELECT RAISE(ABORT, 'published_page_requires_published_media');
END;

CREATE TRIGGER site_page_publish_media_validate
BEFORE UPDATE OF state ON site_pages
WHEN NEW.state = 'PUBLISHED' AND EXISTS (
  SELECT 1
  FROM site_page_blocks b
  LEFT JOIN media_assets a ON a.id = b.asset_id AND a.state = 'PUBLISHED'
  WHERE b.page_id = NEW.id AND b.active = 1 AND b.asset_id IS NOT NULL
    AND a.id IS NULL
)
BEGIN
  SELECT RAISE(ABORT, 'published_page_requires_published_media');
END;

CREATE TRIGGER promotion_publish_media_validate_insert
BEFORE INSERT ON promotions
WHEN NEW.state = 'PUBLISHED' AND NEW.hero_asset_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM media_assets
    WHERE id = NEW.hero_asset_id AND state = 'PUBLISHED'
  )
BEGIN
  SELECT RAISE(ABORT, 'published_promotion_requires_published_media');
END;

CREATE TRIGGER promotion_publish_media_validate_update
BEFORE UPDATE OF state, hero_asset_id ON promotions
WHEN NEW.state = 'PUBLISHED' AND NEW.hero_asset_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM media_assets
    WHERE id = NEW.hero_asset_id AND state = 'PUBLISHED'
  )
BEGIN
  SELECT RAISE(ABORT, 'published_promotion_requires_published_media');
END;

CREATE TRIGGER admin_audit_require_active_admin
BEFORE INSERT ON admin_audit
WHEN NOT EXISTS (
  SELECT 1 FROM users
  WHERE id = NEW.actor_user_id AND role = 'ADMIN' AND active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'audit_requires_active_admin');
END;

CREATE TRIGGER sale_line_before_first_attempt
BEFORE INSERT ON sale_lines
WHEN EXISTS (SELECT 1 FROM payments WHERE sale_id = NEW.sale_id)
BEGIN
  SELECT RAISE(ABORT, 'sale_snapshot_closed');
END;

CREATE TRIGGER sale_consumption_before_first_attempt
BEFORE INSERT ON sale_consumptions
WHEN EXISTS (SELECT 1 FROM payments WHERE sale_id = NEW.sale_id)
BEGIN
  SELECT RAISE(ABORT, 'sale_snapshot_closed');
END;

CREATE TRIGGER payment_validate
BEFORE INSERT ON payments
BEGIN
  SELECT RAISE(ABORT, 'payment_actor_not_allowed')
  WHERE NOT EXISTS (
    SELECT 1 FROM sales s JOIN users u ON u.id = NEW.actor_user_id
    WHERE s.id = NEW.sale_id AND u.active = 1
      AND (
        s.cashier_user_id = u.id
        OR (
          NEW.attempt_no > 1
          AND u.role IN ('ADMIN', 'CASHIER')
        )
      )
      AND NEW.created_at >= s.created_at
  );

  SELECT RAISE(ABORT, 'payment_attempt_out_of_order')
  WHERE NEW.attempt_no <> 1 + COALESCE(
    (SELECT MAX(attempt_no) FROM payments WHERE sale_id = NEW.sale_id), 0
  );

  SELECT RAISE(ABORT, 'sale_already_paid')
  WHERE EXISTS (
    SELECT 1 FROM payments WHERE sale_id = NEW.sale_id AND status = 'APPROVED'
  );

  SELECT RAISE(ABORT, 'sale_amounts_do_not_match')
  WHERE NOT EXISTS (
    SELECT 1
    FROM sales s JOIN sale_lines l ON l.sale_id = s.id
    WHERE s.id = NEW.sale_id AND NEW.amount_cents = s.total_cents
    GROUP BY s.id, s.gross_cents, s.discount_cents, s.taxable_cents,
             s.vat_cents, s.total_cents
    HAVING SUM(l.gross_cents) = s.gross_cents
       AND SUM(l.discount_cents) = s.discount_cents
       AND SUM(l.taxable_cents) = s.taxable_cents
       AND SUM(l.vat_cents) = s.vat_cents
       AND SUM(l.total_cents) = s.total_cents
  );

  SELECT RAISE(ABORT, 'invalid_sale_snapshot')
  WHERE NEW.attempt_no = 1 AND (
    EXISTS (
      SELECT 1
      FROM sale_lines l JOIN products p ON p.id = l.product_id
      WHERE l.sale_id = NEW.sale_id
        AND (p.sellable = 0 OR l.unit_price_cents <> p.price_cents
          OR l.sku_snapshot <> p.sku OR l.name_snapshot <> p.name
          OR NOT EXISTS (SELECT 1 FROM recipe_components r WHERE r.product_id = p.id))
    )
    OR EXISTS (
      SELECT 1
      FROM sale_lines l JOIN recipe_components r ON r.product_id = l.product_id
      LEFT JOIN sale_consumptions c
        ON c.sale_id = l.sale_id AND c.line_no = l.line_no
        AND c.inventory_item_id = r.inventory_item_id
      WHERE l.sale_id = NEW.sale_id
        AND (c.inventory_item_id IS NULL OR c.quantity_milli <> r.quantity_milli * l.quantity)
    )
    OR EXISTS (
      SELECT 1
      FROM sale_consumptions c
      JOIN sale_lines l ON l.sale_id = c.sale_id AND l.line_no = c.line_no
      LEFT JOIN recipe_components r
        ON r.product_id = l.product_id AND r.inventory_item_id = c.inventory_item_id
      WHERE c.sale_id = NEW.sale_id AND r.product_id IS NULL
    )
  );
END;

CREATE TRIGGER invoice_validate_snapshot
BEFORE INSERT ON invoices
BEGIN
  SELECT RAISE(ABORT, 'invoice_snapshot_does_not_match')
  WHERE NOT EXISTS (
    SELECT 1
    FROM sales s
    JOIN payments p ON p.sale_id = s.id AND p.approved_invoice_id = NEW.id
    JOIN invoice_sequences q ON q.series = NEW.series AND q.fiscal_year = NEW.fiscal_year
    WHERE s.id = NEW.sale_id AND p.status = 'APPROVED'
      AND NEW.issued_at = p.created_at
      AND NEW.sequence_number = q.last_number
      AND NEW.customer_kind = s.customer_kind
      AND NEW.customer_name = s.customer_name
      AND NEW.customer_ref IS s.customer_ref
      AND NEW.currency_code = s.currency_code
      AND NEW.discount_bps = s.discount_bps AND NEW.vat_bps = s.vat_bps
      AND NEW.gross_cents = s.gross_cents AND NEW.discount_cents = s.discount_cents
      AND NEW.taxable_cents = s.taxable_cents AND NEW.vat_cents = s.vat_cents
      AND NEW.total_cents = s.total_cents
  );
END;

CREATE TRIGGER invoice_void_validate
BEFORE INSERT ON invoice_voids
BEGIN
  SELECT RAISE(ABORT, 'invalid_invoice_void')
  WHERE NOT EXISTS (
    SELECT 1
    FROM invoices i JOIN users u ON u.id = NEW.actor_user_id
    WHERE i.id = NEW.invoice_id AND NEW.voided_at >= i.issued_at
      AND u.role = 'ADMIN' AND u.active = 1
  );
END;

-- Cada aprobación exige una salida por cada consumo congelado.
-- Cada anulación exige la devolución inversa de cada salida registrada.
CREATE VIEW expected_commercial_movements AS
SELECT
  c.sale_id,
  c.line_no,
  c.inventory_item_id,
  'SALE' AS kind,
  -c.quantity_milli AS delta_milli,
  p.actor_user_id,
  p.created_at
FROM payments AS p
JOIN sale_consumptions AS c ON c.sale_id = p.sale_id
WHERE p.status = 'APPROVED'

UNION ALL

SELECT
  m.sale_id,
  m.line_no,
  m.inventory_item_id,
  'VOID_RETURN' AS kind,
  -m.delta_milli AS delta_milli,
  v.actor_user_id,
  v.voided_at AS created_at
FROM invoice_voids AS v
JOIN invoices AS i ON i.id = v.invoice_id
JOIN inventory_movements AS m ON m.sale_id = i.sale_id
WHERE m.kind = 'SALE';

-- Una aprobación con cero líneas o con una línea sin receta congelada
-- es inconsistente incluso cuando la consulta de movimientos esperados
-- devuelve cero filas.
CREATE VIEW commercial_stock_gaps AS
SELECT p.sale_id, 'SALE' AS kind, 'EMPTY_SALE_OR_RECIPE' AS issue
FROM payments AS p
WHERE p.status = 'APPROVED'
  AND (
    NOT EXISTS (
      SELECT 1 FROM sale_lines AS l WHERE l.sale_id = p.sale_id
    )
    OR EXISTS (
      SELECT 1
      FROM sale_lines AS l
      WHERE l.sale_id = p.sale_id
        AND NOT EXISTS (
          SELECT 1
          FROM sale_consumptions AS c
          WHERE c.sale_id = l.sale_id AND c.line_no = l.line_no
        )
    )
  )

UNION ALL

SELECT e.sale_id, e.kind, 'MISSING_OR_INCORRECT_MOVEMENT' AS issue
FROM expected_commercial_movements AS e
WHERE NOT EXISTS (
  SELECT 1
  FROM inventory_movements AS m
  WHERE m.sale_id = e.sale_id
    AND m.line_no = e.line_no
    AND m.inventory_item_id = e.inventory_item_id
    AND m.kind = e.kind
    AND m.delta_milli = e.delta_milli
    AND m.actor_user_id = e.actor_user_id
    AND m.created_at = e.created_at
);

-- Origen autorizado y cantidad exacta de cada movimiento.
CREATE TRIGGER movement_validate_source
BEFORE INSERT ON inventory_movements
BEGIN
  SELECT RAISE(ABORT, 'inventory_adjustment_requires_admin')
  WHERE NEW.kind IN ('OPENING', 'RECEIPT', 'ADJUSTMENT')
    AND NOT EXISTS (
      SELECT 1 FROM users
      WHERE id = NEW.actor_user_id AND role = 'ADMIN' AND active = 1
    );

  SELECT RAISE(ABORT, 'invalid_commercial_stock_movement')
  WHERE NEW.kind IN ('SALE', 'VOID_RETURN')
    AND NOT EXISTS (
      SELECT 1
      FROM expected_commercial_movements AS e
      WHERE e.sale_id = NEW.sale_id
        AND e.line_no = NEW.line_no
        AND e.inventory_item_id = NEW.inventory_item_id
        AND e.kind = NEW.kind
        AND e.delta_milli = NEW.delta_milli
        AND e.actor_user_id = NEW.actor_user_id
        AND e.created_at = NEW.created_at
    );
END;

-- El movimiento recién insertado ya es visible al actualizar el saldo.
-- Esta guarda también impide fabricar existencias con un UPDATE directo.
CREATE TRIGGER inventory_balance_matches_ledger
BEFORE UPDATE OF on_hand_milli ON inventory_items
WHEN NEW.on_hand_milli <> COALESCE((
  SELECT SUM(m.delta_milli)
  FROM inventory_movements AS m
  WHERE m.inventory_item_id = OLD.id
), 0)
BEGIN
  SELECT RAISE(ABORT, 'inventory_balance_must_match_ledger');
END;

CREATE TRIGGER inventory_item_with_history_no_delete
BEFORE DELETE ON inventory_items
WHEN EXISTS (
  SELECT 1 FROM inventory_movements WHERE inventory_item_id = OLD.id
)
BEGIN
  SELECT RAISE(ABORT, 'inventory_item_has_movements');
END;

-- El predicado de saldo y el descuento se evalúan en el mismo UPDATE.
-- Las devoluciones también se aplican a ingredientes desactivados.
CREATE TRIGGER movement_apply_balance
AFTER INSERT ON inventory_movements
BEGIN
  UPDATE inventory_items
  SET on_hand_milli = on_hand_milli + NEW.delta_milli
  WHERE id = NEW.inventory_item_id
    AND on_hand_milli + NEW.delta_milli BETWEEN 0 AND 1000000000000
    AND (NEW.kind <> 'SALE' OR active = 1);

  SELECT RAISE(ABORT, 'insufficient_stock_inactive_item_or_balance_limit')
  WHERE changes() <> 1;
END;

-- Si falla una sola salida, ABORT revierte el INSERT del pago y todas
-- las salidas y actualizaciones de saldo generadas por esa sentencia.
CREATE TRIGGER payment_approve_consume_inventory
AFTER INSERT ON payments
WHEN NEW.status = 'APPROVED'
BEGIN
  INSERT INTO inventory_movements (
    inventory_item_id, sale_id, line_no, actor_user_id,
    kind, delta_milli, reason, created_at
  )
  SELECT e.inventory_item_id, e.sale_id, e.line_no, e.actor_user_id,
         e.kind, e.delta_milli, 'Venta', e.created_at
  FROM expected_commercial_movements AS e
  WHERE e.sale_id = NEW.sale_id AND e.kind = 'SALE'
  ORDER BY e.inventory_item_id, e.line_no;

  SELECT RAISE(ABORT, 'approved_payment_requires_complete_stock_posting')
  WHERE EXISTS (
    SELECT 1 FROM commercial_stock_gaps
    WHERE sale_id = NEW.sale_id AND kind = 'SALE'
  );
END;

-- Segunda barrera en el punto de emisión. El trigger anterior
-- invoice_validate_snapshot ya exige la aprobación de esta misma venta.
CREATE TRIGGER invoice_requires_posted_inventory
BEFORE INSERT ON invoices
BEGIN
  SELECT RAISE(ABORT, 'invoice_requires_complete_stock_posting')
  WHERE NOT EXISTS (
    SELECT 1 FROM inventory_movements
    WHERE sale_id = NEW.sale_id AND kind = 'SALE'
  ) OR EXISTS (
    SELECT 1 FROM commercial_stock_gaps
    WHERE sale_id = NEW.sale_id AND kind = 'SALE'
  );
END;

CREATE TRIGGER invoice_void_return_inventory
AFTER INSERT ON invoice_voids
BEGIN
  SELECT RAISE(ABORT, 'void_requires_original_stock_posting')
  WHERE EXISTS (
    SELECT 1
    FROM invoices AS i
    JOIN commercial_stock_gaps AS g ON g.sale_id = i.sale_id
    WHERE i.id = NEW.invoice_id AND g.kind = 'SALE'
  );

  INSERT INTO inventory_movements (
    inventory_item_id, sale_id, line_no, actor_user_id,
    kind, delta_milli, reason, created_at
  )
  SELECT e.inventory_item_id, e.sale_id, e.line_no, e.actor_user_id,
         e.kind, e.delta_milli, NEW.reason, e.created_at
  FROM invoices AS i
  JOIN expected_commercial_movements AS e ON e.sale_id = i.sale_id
  WHERE i.id = NEW.invoice_id AND e.kind = 'VOID_RETURN'
  ORDER BY e.inventory_item_id, e.line_no;

  SELECT RAISE(ABORT, 'void_requires_complete_stock_return')
  WHERE EXISTS (
    SELECT 1
    FROM invoices AS i
    JOIN commercial_stock_gaps AS g ON g.sale_id = i.sale_id
    WHERE i.id = NEW.invoice_id AND g.kind = 'VOID_RETURN'
  );
END;

-- Historial comercial y administrativo de solo inserción.
CREATE TRIGGER sales_no_update BEFORE UPDATE ON sales
BEGIN SELECT RAISE(ABORT, 'sales_are_immutable'); END;
CREATE TRIGGER sales_no_delete BEFORE DELETE ON sales
BEGIN SELECT RAISE(ABORT, 'sales_are_immutable'); END;

CREATE TRIGGER sale_lines_no_update BEFORE UPDATE ON sale_lines
BEGIN SELECT RAISE(ABORT, 'sale_lines_are_immutable'); END;
CREATE TRIGGER sale_lines_no_delete BEFORE DELETE ON sale_lines
BEGIN SELECT RAISE(ABORT, 'sale_lines_are_immutable'); END;

CREATE TRIGGER sale_consumptions_no_update BEFORE UPDATE ON sale_consumptions
BEGIN SELECT RAISE(ABORT, 'sale_consumptions_are_immutable'); END;
CREATE TRIGGER sale_consumptions_no_delete BEFORE DELETE ON sale_consumptions
BEGIN SELECT RAISE(ABORT, 'sale_consumptions_are_immutable'); END;

CREATE TRIGGER payments_no_update BEFORE UPDATE ON payments
BEGIN SELECT RAISE(ABORT, 'payments_are_immutable'); END;
CREATE TRIGGER payments_no_delete BEFORE DELETE ON payments
BEGIN SELECT RAISE(ABORT, 'payments_are_immutable'); END;

CREATE TRIGGER invoices_no_update BEFORE UPDATE ON invoices
BEGIN SELECT RAISE(ABORT, 'invoices_are_immutable'); END;
CREATE TRIGGER invoices_no_delete BEFORE DELETE ON invoices
BEGIN SELECT RAISE(ABORT, 'invoices_are_immutable'); END;

CREATE TRIGGER invoice_voids_no_update BEFORE UPDATE ON invoice_voids
BEGIN SELECT RAISE(ABORT, 'invoice_voids_are_immutable'); END;
CREATE TRIGGER invoice_voids_no_delete BEFORE DELETE ON invoice_voids
BEGIN SELECT RAISE(ABORT, 'invoice_voids_are_immutable'); END;

CREATE TRIGGER inventory_movements_no_update BEFORE UPDATE ON inventory_movements
BEGIN SELECT RAISE(ABORT, 'inventory_movements_are_immutable'); END;
CREATE TRIGGER inventory_movements_no_delete BEFORE DELETE ON inventory_movements
BEGIN SELECT RAISE(ABORT, 'inventory_movements_are_immutable'); END;

CREATE TRIGGER admin_audit_no_update BEFORE UPDATE ON admin_audit
BEGIN SELECT RAISE(ABORT, 'admin_audit_is_immutable'); END;
CREATE TRIGGER admin_audit_no_delete BEFORE DELETE ON admin_audit
BEGIN SELECT RAISE(ABORT, 'admin_audit_is_immutable'); END;

CREATE VIEW sale_status AS
SELECT s.id AS sale_id, i.id AS invoice_id,
       CASE WHEN v.invoice_id IS NOT NULL THEN 'VOID'
            WHEN i.id IS NOT NULL THEN 'PAID'
            ELSE 'PAYMENT_FAILED' END AS status
FROM sales AS s
LEFT JOIN invoices AS i ON i.sale_id = s.id
LEFT JOIN invoice_voids AS v ON v.invoice_id = i.id;

CREATE VIEW invoice_events AS
SELECT id AS invoice_id, issued_at AS event_at, 'ISSUED' AS event_type, 1 AS sign,
       currency_code, gross_cents, discount_cents, taxable_cents, vat_cents, total_cents
FROM invoices
UNION ALL
SELECT i.id, v.voided_at, 'VOID', -1,
       i.currency_code, i.gross_cents, i.discount_cents,
       i.taxable_cents, i.vat_cents, i.total_cents
FROM invoice_voids AS v
JOIN invoices AS i ON i.id = v.invoice_id;
