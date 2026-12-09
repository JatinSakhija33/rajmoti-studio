-- 0006_verified_payment_caps.sql
-- Prevent concurrent/manual writers from marking receipts above the authoritative
-- order total. SQLite serializes writers; both INSERT and UPDATE must be guarded.
-- Does not mutate historical rows and leaves pending attempts unaffected.
CREATE TRIGGER IF NOT EXISTS order_payment_verified_cap_insert
BEFORE INSERT ON order_payments
WHEN NEW.status = 'verified' AND
  (
    COALESCE((SELECT SUM(amount_paise) FROM order_payments
      WHERE order_id = NEW.order_id AND status = 'verified'),0) + NEW.amount_paise
    > COALESCE((SELECT total_amount_paise FROM orders WHERE id = NEW.order_id),0)
  )
BEGIN
  SELECT RAISE(ABORT,'Verified payment would exceed order total');
END;

CREATE TRIGGER IF NOT EXISTS order_payment_verified_cap_update
BEFORE UPDATE OF status, amount_paise, order_id ON order_payments
WHEN NEW.status = 'verified' AND
  (
    COALESCE((SELECT SUM(amount_paise) FROM order_payments
      WHERE order_id = NEW.order_id AND id != OLD.id AND status = 'verified'),0)
    + NEW.amount_paise
    > COALESCE((SELECT total_amount_paise FROM orders WHERE id = NEW.order_id),0)
  )
BEGIN
  SELECT RAISE(ABORT,'Verified payment would exceed order total');
END;
