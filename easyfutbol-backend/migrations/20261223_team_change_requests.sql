-- Solicitudes de cambio de equipo (ventaja Plus): quién lo pide, quién le cambia
-- el sitio y cómo acaba. Aplicar ANTES de reiniciar el backend. Idempotente.
-- open = esperando a alguien; done = hecho (accepted_by NULL si había hueco libre);
-- expired = se cumplió el plazo; undone = lo deshizo un admin.
CREATE TABLE IF NOT EXISTS match_team_change_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  match_id INT NOT NULL,
  user_id INT NOT NULL,
  inscription_id INT NOT NULL,
  from_color ENUM('white','black') NOT NULL,
  to_color ENUM('white','black') NOT NULL,
  status ENUM('open','done','cancelled','expired','undone') NOT NULL DEFAULT 'open',
  accepted_by INT NULL,
  accepted_inscription_id INT NULL,
  resolved_by_admin INT NULL,
  notified_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME NULL,
  KEY idx_team_change_match (match_id, status),
  KEY idx_team_change_user (user_id, match_id),
  KEY idx_team_change_status (status, created_at),
  CONSTRAINT fk_team_change_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
  CONSTRAINT fk_team_change_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_team_change_accepted FOREIGN KEY (accepted_by) REFERENCES users(id) ON DELETE SET NULL
);

-- "No, gracias": no se le vuelve a enseñar esa solicitud.
CREATE TABLE IF NOT EXISTS match_team_change_declines (
  request_id BIGINT UNSIGNED NOT NULL,
  user_id INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (request_id, user_id),
  CONSTRAINT fk_team_change_decline_request FOREIGN KEY (request_id) REFERENCES match_team_change_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_team_change_decline_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- EasyPoints para quien cede su sitio.
ALTER TABLE easypoints_ledger
  MODIFY source_type ENUM('challenge','streak','purchase','admin','milestone','team_change') NOT NULL;
