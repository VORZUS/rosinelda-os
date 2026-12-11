# Database Core QA

## Scope and evidence

This report covers the local-only database core in migration `0001_database_core.sql`. The QA Master is a test plan, not a result; the outcomes below are only evidence from this repository's local SQLite/libSQL integration tests. No production Turso database, credentials, or remote migration were used.

The migration contains 20 business tables: `users`, `sessions`, `admin_audit`, `store_settings`, `categories`, `inventory_items`, `media_assets`, `products`, `recipe_components`, `sales`, `sale_lines`, `sale_consumptions`, `payments`, `invoice_sequences`, `invoices`, `invoice_voids`, `inventory_movements`, `site_pages`, `site_page_blocks`, and `promotions`. The runner creates the separate `schema_migrations` ledger.

It declares 17 named indexes: `ix_sessions_active_user`, `ix_audit_time`, `ix_audit_entity`, `ix_products_catalog`, `ix_products_category_catalog`, `ix_products_public_asset`, `ix_recipe_inventory`, `ix_sales_cashier_time`, `ix_sale_lines_product`, `ix_payment_rejected_time`, `ix_invoices_issued`, `ix_invoice_voids_time`, `ix_inventory_item_history`, `ix_site_blocks_render`, `ix_site_blocks_public_asset`, `ix_promotions_live`, and `ix_promotions_public_asset`. Primary keys, unique constraints, and their implicit indexes are additional to this count.

The 47 triggers cover:

- Product, settings, session, recipe, and inventory rules: `product_insert_draft`, `store_settings_no_delete`, `session_insert_requires_active_user`, `product_validate_recipe`, `recipe_insert_draft`, `recipe_update_draft`, `recipe_delete_draft`, `inventory_prevent_disable_used_item`, `inventory_insert_zero`.
- Approved-media lifecycle and public content: `media_start_staged`, `media_publish_admin`, `product_public_media_validate`, `media_prevent_retire_public_asset`, `site_page_block_media_validate_insert`, `site_page_block_media_validate_update`, `site_page_publish_media_validate`, `promotion_publish_media_validate_insert`, `promotion_publish_media_validate_update`.
- Audit authorization: `admin_audit_require_active_admin`.
- Sale and invoice snapshots: `sale_line_before_first_attempt`, `sale_consumption_before_first_attempt`, `payment_validate`, `invoice_validate_snapshot`, `invoice_void_validate`.
- Inventory ledger and reversal: `movement_validate_source`, `inventory_balance_matches_ledger`, `inventory_item_with_history_no_delete`, `movement_apply_balance`, `payment_approve_consume_inventory`, `invoice_requires_posted_inventory`, `invoice_void_return_inventory`.
- Historical immutability: update/delete guards for `sales`, `sale_lines`, `sale_consumptions`, `payments`, `invoices`, `invoice_voids`, `inventory_movements`, and `admin_audit`.

The schema also defines four views: `expected_commercial_movements`, `commercial_stock_gaps`, `sale_status`, and `invoice_events`.

## Migration and seed decisions

- The candidate's connection-level `PRAGMA` statements are not embedded in the schema migration. The runner enables and verifies `foreign_keys` and `recursive_triggers` for each connection.
- Products must reference a category; the singleton settings row cannot be deleted; sessions require an active user; audit insertion requires an active ADMIN.
- A sellable product or published page/promotion cannot reference staged or retired media. Media in use by public content cannot be retired.
- Payment retry attempts may be made by an active ADMIN or CASHIER, while the initial attempt remains restricted to the sale's assigned cashier. This aligns `CON-07` with two-cashier retries while still allowing only one approved payment.
- Migration files are contiguous and checksummed. Each migration and ledger write share a transaction; applied checksums, required triggers, and foreign-key integrity are verified.
- The disposable database CLI only accepts a local file under the operating system temporary directory. The server client is lazy, server-only, and accepts only `libsql://` URLs; this phase did not invoke it.
- The repeatable demo seed contains synthetic `example.test` users, QA categories/products, ingredients, recipes, and opening ledger entries. It does not import the documented commercial catalog. Re-running it verifies an exact known seed rather than overwriting non-seed data.

## QA results

`tests/integration/database-core.test.ts` exercises:

| Case | Result |
|---|---|
| Foreign keys, PRAGMAs, required triggers, schema constraints | Passed |
| `CAT-06`: repeatable synthetic seed across clean databases | Passed |
| `INV-01`: inventory ledger changes on-hand balance | Passed |
| `INV-02`: approved sale consumes frozen recipe quantities | Passed |
| `INV-03`: insufficient stock rolls back payment, invoice, and movements | Passed |
| Active-session, ADMIN audit, recipe immutability, public-media rules | Passed |
| `CON-01`: duplicate checkout submissions have one commit | Passed |
| `CON-02`: two cashiers cannot consume the final ingredient balance | Passed |
| `CON-03`: parallel requests receive unique sequential invoice numbers | Passed with a test-only single-writer queue |
| `CON-04`: duplicate void is rejected; inventory is restored once | Passed |
| `CON-05`: invoice failure rolls back the sale transaction and sequence | Passed |
| `CON-07`: different cashiers cannot approve the same rejected sale twice | Passed |
| Immutable historical records | Passed |

`CON-03` is deliberately reported with a limitation: the local file-backed libSQL adapter can return `SQLITE_BUSY` while two separate successful write transactions commit at once. The test submits requests in parallel but serializes their writes, then verifies distinct sequence numbers. It does not prove two simultaneous successful database commits; that remains for a Turso-backed, authorized environment. The other file-backed race tests assert the expected uniqueness, stock, void, or payment-attempt conflict rather than treating a lock error as a valid business rejection.

The full Vitest run completed **50 tests across 4 files** successfully. `CATALOG_SOURCE_DIR` was set for that command so the existing authorized catalog-source test executed rather than being discovered as an empty suite.

## Remaining risks and non-claims

- No application checkout service exists in this phase; these are persistence/trigger tests, not evidence for HTTP authorization, payment simulation, or end-to-end sales.
- Remote transaction isolation, contention retry strategy, and invoice sequencing were not tested against Turso.
- The seed is synthetic QA data only. It is not a production catalog, price list, recipe, stock count, or credential set.
- The acceptance plan's cases are not globally complete or approved by these database tests.
