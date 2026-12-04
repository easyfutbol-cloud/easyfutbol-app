-- Gol y parada de la semana: un ganador por categoría, semana (lunes) y sede.
-- rewarded = se le dio 1 EasyPass en esa sede y se le avisó. Las semanas
-- anteriores al premio (desde abril) se guardan solo para el perfil.
CREATE TABLE IF NOT EXISTS weekly_awards (
  id INT NOT NULL AUTO_INCREMENT,
  category ENUM('goal','save') NOT NULL,
  week_start DATE NOT NULL,
  location_id INT NOT NULL,
  user_id INT NOT NULL,
  video_url VARCHAR(500) NULL,
  rewarded TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_weekly_award (category, week_start, location_id),
  KEY idx_weekly_award_user (user_id, week_start),
  KEY idx_weekly_award_week (week_start),
  CONSTRAINT fk_weekly_award_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Movimiento de EasyPass del premio.
SET @award_type_definition = (
  SELECT COLUMN_TYPE FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'easypass_transactions' AND COLUMN_NAME = 'type' LIMIT 1
);
SET @award_type_nullable = (
  SELECT IS_NULLABLE FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'easypass_transactions' AND COLUMN_NAME = 'type' LIMIT 1
);
SET @award_type_default = (
  SELECT COLUMN_DEFAULT FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'easypass_transactions' AND COLUMN_NAME = 'type' LIMIT 1
);
SET @award_type_extended = IF(
  @award_type_definition IS NULL
    OR LEFT(@award_type_definition, 5) <> 'enum('
    OR LOCATE('''weekly_award''', @award_type_definition) > 0,
  NULL,
  CONCAT(LEFT(@award_type_definition, LENGTH(@award_type_definition) - 1), ',''weekly_award'')')
);
SET @award_type_statement = IF(
  @award_type_extended IS NULL,
  'SELECT 1',
  CONCAT(
    'ALTER TABLE easypass_transactions MODIFY COLUMN type ', @award_type_extended,
    IF(@award_type_nullable = 'YES', ' NULL', ' NOT NULL'),
    IF(@award_type_default IS NULL, '', CONCAT(' DEFAULT ', QUOTE(@award_type_default)))
  )
);
PREPARE award_type_migration FROM @award_type_statement;
EXECUTE award_type_migration;
DEALLOCATE PREPARE award_type_migration;

-- Aviso al ganador.
ALTER TABLE social_notifications MODIFY type ENUM(
  'friend_request','friend_accepted','match_invitation','group_invitation',
  'match_cancelled','match_updated','easypass_gift',
  'post_match_summary','unclaimed_tickets','easypoints_reward',
  'slot_alert','reactivation','idle_balance','friend_joined','profile_reaction',
  'match_video','friend_league','weekly_award'
) NOT NULL;
