-- Enlaces de partido (/partido/<id>) e invitaciones: cuántas veces se comparte
-- un partido, cuántas se abre el enlace y cuántas reservas salen de él.
-- open = alguien abre el enlace en el navegador (sin jugador: puede no tener la app).
-- share = un jugador comparte el enlace; app_open = entra al partido desde el
-- enlace; booking = reserva después de llegar por el enlace.
CREATE TABLE IF NOT EXISTS match_link_events (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  match_id INT NOT NULL,
  user_id INT NULL,
  event ENUM('open','share','app_open','booking') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_match_link_events_time (event, created_at),
  KEY idx_match_link_events_match (match_id, event),
  CONSTRAINT fk_match_link_events_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
  CONSTRAINT fk_match_link_events_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);
