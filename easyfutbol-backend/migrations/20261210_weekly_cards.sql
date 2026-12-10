-- Cartas semanales 2027: las que gana cada jugador y el diseño que lleva puesto.
-- Migración idempotente. Aplicar ANTES de reiniciar el backend: el perfil y la
-- app leen las columnas nuevas de users.
--
-- user_weekly_cards: una carta por jugador y semana (week_start = lunes, hora
-- de Madrid). card_json es la foto de su carta al ganarla (media, rango,
-- atributos) y ya no cambia. via: welcome | legendary | two_matches | challenge.
CREATE TABLE IF NOT EXISTS user_weekly_cards (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  week_start DATE NOT NULL,
  card_key VARCHAR(40) NOT NULL,
  sede VARCHAR(20) NULL,
  via VARCHAR(20) NOT NULL,
  card_json JSON NOT NULL,
  earned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_weekly_cards_week (user_id, week_start),
  KEY idx_user_weekly_cards_key (card_key),
  CONSTRAINT fk_user_weekly_cards_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- users.equipped_card_key: diseño que lleva puesto (NULL = carta clásica).
SET @sql_users_equipped = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'equipped_card_key') > 0,
  'SELECT 1',
  'ALTER TABLE users ADD COLUMN equipped_card_key VARCHAR(40) NULL'
);
PREPARE stmt_users_equipped FROM @sql_users_equipped;
EXECUTE stmt_users_equipped;
DEALLOCATE PREPARE stmt_users_equipped;

-- Cambio de posición: vale para el reto desde el lunes siguiente. Se guarda la
-- posición que tenía al empezar la semana del cambio y el lunes de esa semana.
SET @sql_users_card_pos = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'card_position_prev') > 0,
  'SELECT 1',
  'ALTER TABLE users
     ADD COLUMN card_position_prev ENUM(''goalkeeper'',''defender'',''midfielder'',''forward'') NULL,
     ADD COLUMN card_position_week DATE NULL'
);
PREPARE stmt_users_card_pos FROM @sql_users_card_pos;
EXECUTE stmt_users_card_pos;
DEALLOCATE PREPARE stmt_users_card_pos;

-- Avisos: carta conseguida y "te falta 1 partido".
ALTER TABLE social_notifications MODIFY type ENUM(
  'friend_request','friend_accepted','match_invitation','group_invitation',
  'match_cancelled','match_updated','easypass_gift',
  'post_match_summary','unclaimed_tickets','easypoints_reward',
  'slot_alert','reactivation','idle_balance','friend_joined','profile_reaction',
  'match_video','friend_league','weekly_award','weekly_card'
) NOT NULL;
