ALTER TABLE checkout_requests ADD COLUMN IF NOT EXISTS created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_sales_orders_status_expires ON sales_orders(status,expires_at);
CREATE INDEX IF NOT EXISTS idx_audit_events_created ON audit_events(created_at);
CREATE INDEX IF NOT EXISTS idx_operation_requests_created ON operation_requests(created_at);
CREATE INDEX IF NOT EXISTS idx_checkout_requests_created ON checkout_requests(created_at);
CREATE INDEX IF NOT EXISTS idx_reservations_service ON stock_reservations(service_id,status,expires_at);
