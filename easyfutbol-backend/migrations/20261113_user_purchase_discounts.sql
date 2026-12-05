-- Descuentos personales de un solo uso en la próxima compra de un pack EasyPass
-- (p. ej. compensar a los jugadores de un partido). Se dan con SQL o script.
-- 'available' = sin usar, 'pending' = checkout abierto con el descuento,
-- 'used' = pagado (lo marca el webhook de Stripe).
CREATE TABLE IF NOT EXISTS user_purchase_discounts (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  percent TINYINT UNSIGNED NOT NULL,
  reason VARCHAR(160) NULL,
  status ENUM('available','pending','used') NOT NULL DEFAULT 'available',
  stripe_session_id VARCHAR(255) NULL,
  expires_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  used_at DATETIME NULL,
  KEY idx_user_purchase_discounts_user (user_id, status),
  CONSTRAINT fk_user_purchase_discounts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_user_purchase_discounts_percent CHECK (percent > 0 AND percent < 100)
);
