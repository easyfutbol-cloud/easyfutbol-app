-- Errores de la app (y del servidor) agrupados, para enterarse de los fallos
-- antes de que un jugador se queje. Migración idempotente.
--
-- Una fila por tipo de error (fingerprint): no se guarda cada ocurrencia, solo
-- cuántas van, la primera y la última vez, y el detalle de la última.

CREATE TABLE IF NOT EXISTS app_error_groups (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  fingerprint CHAR(40) NOT NULL,
  -- app: la app móvil · server: el backend
  source VARCHAR(10) NOT NULL DEFAULT 'app',
  name VARCHAR(120) NOT NULL,
  message VARCHAR(500) NOT NULL,
  stack TEXT NULL,
  screen VARCHAR(80) NULL,
  platform VARCHAR(10) NULL,
  app_version VARCHAR(30) NULL,
  update_id VARCHAR(64) NULL,
  is_fatal TINYINT(1) NOT NULL DEFAULT 0,
  occurrences INT UNSIGNED NOT NULL DEFAULT 1,
  last_user_id INT NULL,
  first_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Marcado como arreglado desde el panel; si vuelve a pasar se reabre solo.
  resolved_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_app_error_groups_fingerprint (fingerprint),
  KEY idx_app_error_groups_open (resolved_at, last_seen_at)
);
