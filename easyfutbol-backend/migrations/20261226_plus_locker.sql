-- Vestuario Plus: tres conjuntos por socio (placa, marco animado, pintura,
-- título, celebración de gol y contador), uno puesto. Sin filas = conjunto de
-- serie. Al dejar el Plus se conservan pero no se enseñan. Idempotente.
CREATE TABLE IF NOT EXISTS user_plus_looks (
  user_id INT NOT NULL,
  slot TINYINT UNSIGNED NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 0,
  plate VARCHAR(32) NULL,
  frame VARCHAR(32) NULL,
  paint VARCHAR(32) NOT NULL DEFAULT 'amatista',
  title VARCHAR(40) NULL,
  goal VARCHAR(32) NULL,
  counter VARCHAR(16) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, slot),
  CONSTRAINT fk_plus_look_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- El contador de la placa cuenta desde que se estrena: base es el total de
-- carrera de ese día. Se guarda una sola vez, así que cambiar de conjunto y
-- volver no lo pone a cero.
CREATE TABLE IF NOT EXISTS user_plus_counters (
  user_id INT NOT NULL,
  metric VARCHAR(16) NOT NULL,
  base INT NOT NULL DEFAULT 0,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, metric),
  CONSTRAINT fk_plus_counter_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Piezas del mes ganadas (Plus y 2 partidos en su mes). Son para siempre: al
-- dejar el Plus se guardan. seen_at: cuándo se le enseñó la celebración.
CREATE TABLE IF NOT EXISTS user_plus_pieces (
  user_id INT NOT NULL,
  piece VARCHAR(32) NOT NULL,
  month CHAR(7) NOT NULL,
  earned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  seen_at DATETIME NULL,
  PRIMARY KEY (user_id, piece),
  CONSTRAINT fk_plus_piece_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
