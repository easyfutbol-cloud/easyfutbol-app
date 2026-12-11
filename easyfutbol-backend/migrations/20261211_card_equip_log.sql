-- Historial de cartas puestas: una fila cada vez que un jugador se cambia la
-- carta del perfil (card_key NULL = vuelve a la clásica). Lo lee el Panel →
-- Cartas puestas. Idempotente. Se puede aplicar antes o después de reiniciar:
-- si la tabla aún no existe, cambiarse de carta sigue funcionando (solo no se
-- apunta).
CREATE TABLE IF NOT EXISTS user_card_equip_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  card_key VARCHAR(40) NULL,
  prev_card_key VARCHAR(40) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_card_equip_log_user (user_id, created_at),
  KEY idx_card_equip_log_created (created_at),
  CONSTRAINT fk_card_equip_log_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
