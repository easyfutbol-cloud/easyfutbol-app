-- Encuestas anónimas y temporales que se muestran en la portada de la app.
-- Migración idempotente: solo crea las tablas si no existen.
--
-- Anonimato: las respuestas (survey_responses) no guardan usuario, email, nombre
-- ni hora; su id es aleatorio (UUID) para que el orden de inserción no permita
-- cruzarlas con survey_seen. survey_seen solo dice "este usuario ya la vio"
-- (respondida o cerrada, sin distinguir) y tampoco guarda la hora.

CREATE TABLE IF NOT EXISTS surveys (
  survey_key VARCHAR(40) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  -- Sede (users.preferred_location) a la que se enseña.
  audience_location VARCHAR(30) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (survey_key)
);

-- Una fila por persona con sus dos respuestas, para poder cruzarlas sin identificarla.
CREATE TABLE IF NOT EXISTS survey_responses (
  id CHAR(36) NOT NULL,
  survey_key VARCHAR(40) NOT NULL,
  q1_option VARCHAR(30) NOT NULL,
  q2_option VARCHAR(30) NOT NULL,
  -- Valor genérico de la sede, igual para todos ("Valladolid").
  location VARCHAR(30) NOT NULL,
  -- Solo el día (hora de Madrid), nunca la hora.
  answered_on DATE NOT NULL,
  PRIMARY KEY (id),
  KEY idx_survey_responses_key (survey_key)
);

CREATE TABLE IF NOT EXISTS survey_seen (
  survey_key VARCHAR(40) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (survey_key, user_id)
);

-- Encuesta de comunidad de Valladolid. Se crea desactivada: se activa desde
-- Panel → Encuesta (72 h) o por SQL.
INSERT IGNORE INTO surveys (survey_key, is_active, audience_location)
VALUES ('comunidad_vll_2026', 0, 'valladolid');
