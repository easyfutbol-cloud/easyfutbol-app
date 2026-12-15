-- Sorteo mensual Plus: cada día 25 a las 16:00 (Madrid) la app sortea 5 EasyPass
-- entre los Plus que ya lo eran 5 días antes. Una fila por mes (evita sortear dos veces).
CREATE TABLE IF NOT EXISTS plus_raffles (
  raffle_month CHAR(7) NOT NULL,
  draw_at DATETIME NOT NULL,
  eligible_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (raffle_month)
);

CREATE TABLE IF NOT EXISTS plus_raffle_winners (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  raffle_month CHAR(7) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NOT NULL,
  easypass INT UNSIGNED NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_plus_raffle_winner (raffle_month, user_id),
  KEY idx_plus_raffle_user (user_id)
);

-- Movimiento de EasyPass 'plus_raffle' (el ENUM tiene que incluirlo o el INSERT falla).
SET @raffle_type_definition = (
  SELECT COLUMN_TYPE FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'easypass_transactions' AND COLUMN_NAME = 'type' LIMIT 1
);
SET @raffle_type_nullable = (
  SELECT IS_NULLABLE FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'easypass_transactions' AND COLUMN_NAME = 'type' LIMIT 1
);
SET @raffle_type_default = (
  SELECT COLUMN_DEFAULT FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'easypass_transactions' AND COLUMN_NAME = 'type' LIMIT 1
);
SET @raffle_type_extended = IF(
  @raffle_type_definition IS NULL
    OR LEFT(@raffle_type_definition, 5) <> 'enum('
    OR LOCATE('''plus_raffle''', @raffle_type_definition) > 0,
  NULL,
  CONCAT(LEFT(@raffle_type_definition, LENGTH(@raffle_type_definition) - 1), ',''plus_raffle'')')
);
SET @raffle_type_statement = IF(
  @raffle_type_extended IS NULL,
  'SELECT 1',
  CONCAT(
    'ALTER TABLE easypass_transactions MODIFY COLUMN type ', @raffle_type_extended,
    IF(@raffle_type_nullable = 'YES', ' NULL', ' NOT NULL'),
    IF(@raffle_type_default IS NULL, '', CONCAT(' DEFAULT ', QUOTE(@raffle_type_default)))
  )
);
PREPARE raffle_type_migration FROM @raffle_type_statement;
EXECUTE raffle_type_migration;
DEALLOCATE PREPARE raffle_type_migration;
