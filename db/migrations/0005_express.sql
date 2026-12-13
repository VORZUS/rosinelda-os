CREATE TABLE express_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL CHECK (enabled IN (0,1)),
  ttl_minutes INTEGER NOT NULL CHECK (ttl_minutes BETWEEN 5 AND 120)
) STRICT;
INSERT INTO express_settings VALUES (1, 0, 30);

CREATE TABLE express_orders (
  turn INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE CHECK (length(code) = 24),
  request_key TEXT NOT NULL UNIQUE,
  items_json TEXT NOT NULL CHECK (json_valid(items_json)),
  quote_json TEXT NOT NULL CHECK (json_valid(quote_json)),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PAID','PREPARING','READY','DELIVERED','CANCELLED')),
  sale_id TEXT UNIQUE REFERENCES sales(id),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK (expires_at > created_at),
  updated_at INTEGER NOT NULL,
  CHECK (status IN ('PENDING','CANCELLED') OR sale_id IS NOT NULL)
) STRICT;

CREATE INDEX ix_express_created ON express_orders(created_at);
CREATE INDEX ix_express_queue ON express_orders(status, turn);

CREATE TRIGGER express_invoice_paid
AFTER INSERT ON invoices
BEGIN
  UPDATE express_orders SET status = 'PAID', updated_at = NEW.issued_at
  WHERE sale_id = NEW.sale_id AND status = 'PENDING';
END;

CREATE TRIGGER express_invoice_voided
AFTER INSERT ON invoice_voids
BEGIN
  UPDATE express_orders SET status = 'CANCELLED', updated_at = NEW.voided_at
  WHERE sale_id = (SELECT sale_id FROM invoices WHERE id = NEW.invoice_id);
END;
