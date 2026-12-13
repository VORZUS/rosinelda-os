-- migration: foreign_keys_off

ALTER TABLE categories
  ADD COLUMN status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('PROPOSED', 'ACTIVE', 'INACTIVE'));
ALTER TABLE categories
  ADD COLUMN source_kind TEXT NOT NULL DEFAULT 'SYNTHETIC'
    CHECK (source_kind IN ('DOCUMENTED', 'HISTORICAL', 'SYNTHETIC', 'MANUAL'));
ALTER TABLE categories
  ADD COLUMN source_ids_json TEXT NOT NULL DEFAULT '[]'
    CHECK (
      length(source_ids_json) <= 4000
      AND CASE WHEN json_valid(source_ids_json)
        THEN json_type(source_ids_json) = 'array'
        ELSE 0 END
    );
ALTER TABLE categories
  ADD COLUMN source_metadata_json TEXT NOT NULL DEFAULT '{}'
    CHECK (
      length(source_metadata_json) <= 16000
      AND CASE WHEN json_valid(source_metadata_json)
        THEN json_type(source_metadata_json) = 'object'
        ELSE 0 END
    );

DROP TRIGGER product_insert_draft;
DROP TRIGGER product_validate_recipe;
DROP TRIGGER product_public_media_validate;
DROP TRIGGER recipe_insert_draft;
DROP TRIGGER recipe_update_draft;
DROP TRIGGER recipe_delete_draft;
DROP TRIGGER inventory_prevent_disable_used_item;
DROP TRIGGER media_prevent_retire_public_asset;
DROP TRIGGER payment_validate;

CREATE TABLE products_3c (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES categories(id),
  image_asset_id TEXT REFERENCES media_assets(id),
  sku TEXT NOT NULL UNIQUE CHECK (length(sku) BETWEEN 1 AND 80),
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 1 AND 120),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 4000),
  price_cents INTEGER CHECK (
    price_cents IS NULL OR price_cents BETWEEN 0 AND 100000000
  ),
  sellable INTEGER NOT NULL DEFAULT 0 CHECK (sellable IN (0, 1)),
  catalog_state TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (catalog_state IN ('DRAFT', 'ACTIVE', 'INACTIVE')),
  source_kind TEXT NOT NULL DEFAULT 'SYNTHETIC'
    CHECK (source_kind IN ('DOCUMENTED', 'HISTORICAL', 'SYNTHETIC', 'MANUAL')),
  commercial_status TEXT NOT NULL DEFAULT 'DEMONSTRATION'
    CHECK (commercial_status IN (
      'PENDING_CONFIRMATION', 'CONFIRMED', 'DEMONSTRATION'
    )),
  source_ids_json TEXT NOT NULL DEFAULT '[]'
    CHECK (
      length(source_ids_json) <= 4000
      AND CASE WHEN json_valid(source_ids_json)
        THEN json_type(source_ids_json) = 'array'
        ELSE 0 END
    ),
  source_metadata_json TEXT NOT NULL DEFAULT '{}'
    CHECK (
      length(source_metadata_json) <= 16000
      AND CASE WHEN json_valid(source_metadata_json)
        THEN json_type(source_metadata_json) = 'object'
        ELSE 0 END
    ),
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 10000),
  CHECK (
    sellable = 0 OR
    (price_cents IS NOT NULL AND catalog_state = 'ACTIVE')
  )
) STRICT;

INSERT INTO products_3c (
  id, category_id, image_asset_id, sku, slug, name, description,
  price_cents, sellable, catalog_state, source_kind, commercial_status,
  source_ids_json, source_metadata_json, sort_order
)
SELECT
  id, category_id, image_asset_id, sku, slug, name, description,
  price_cents, sellable,
  CASE WHEN sellable = 1 THEN 'ACTIVE' ELSE 'DRAFT' END,
  'SYNTHETIC', 'DEMONSTRATION', '[]', '{}', sort_order
FROM products;

DROP TABLE products;
ALTER TABLE products_3c RENAME TO products;

CREATE INDEX ix_products_catalog
  ON products(sort_order, id) WHERE sellable = 1;
CREATE INDEX ix_products_category_catalog
  ON products(category_id, sort_order, id) WHERE sellable = 1;
CREATE INDEX ix_products_public_asset
  ON products(image_asset_id) WHERE sellable = 1;
CREATE INDEX ix_products_public_catalog
  ON products(category_id, sort_order, name, id)
  WHERE catalog_state = 'ACTIVE';
CREATE INDEX ix_products_admin_catalog
  ON products(catalog_state, source_kind, sort_order, id);
CREATE INDEX ix_categories_public_catalog
  ON categories(status, sort_order, id) WHERE status = 'ACTIVE';

CREATE TRIGGER product_insert_draft
BEFORE INSERT ON products WHEN NEW.sellable = 1
BEGIN
  SELECT RAISE(ABORT, 'product_must_start_as_draft');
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

CREATE TRIGGER product_validate_recipe
BEFORE UPDATE OF sellable ON products WHEN NEW.sellable = 1
BEGIN
  SELECT RAISE(ABORT, 'invalid_product_recipe')
  WHERE NEW.price_cents IS NULL
    OR NEW.catalog_state <> 'ACTIVE'
    OR NOT EXISTS (
      SELECT 1 FROM categories
      WHERE id = NEW.category_id AND status = 'ACTIVE'
    )
    OR NOT EXISTS (
      SELECT 1 FROM recipe_components WHERE product_id = NEW.id
    )
    OR EXISTS (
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

CREATE TRIGGER product_active_category_validate
BEFORE UPDATE OF catalog_state, category_id ON products
WHEN NEW.catalog_state = 'ACTIVE'
  AND NOT EXISTS (
    SELECT 1 FROM categories
    WHERE id = NEW.category_id AND status = 'ACTIVE'
  )
BEGIN
  SELECT RAISE(ABORT, 'product_category_not_active');
END;

CREATE TRIGGER category_cannot_disable_sellable_products
BEFORE UPDATE OF status ON categories
WHEN NEW.status <> 'ACTIVE'
  AND EXISTS (
    SELECT 1 FROM products
    WHERE category_id = OLD.id AND sellable = 1
  )
BEGIN
  SELECT RAISE(ABORT, 'category_has_sellable_products');
END;
