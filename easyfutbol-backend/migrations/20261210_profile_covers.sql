-- Portadas predeterminadas y ganadas con retos. Migración idempotente.
--
-- users.equipped_cover: código de la portada elegida (NULL = su foto subida
-- en banner_url, o el degradado de su color si no tiene foto). Elegir una
-- portada no borra la foto: puede volver a ella. El catálogo y las reglas
-- viven en src/services/profileCoverRules.js; los desbloqueos se calculan
-- al consultar, no se guardan.
SET @sql_equipped_cover = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'equipped_cover') > 0,
  'SELECT 1',
  'ALTER TABLE users ADD COLUMN equipped_cover VARCHAR(40) NULL'
);
PREPARE stmt_equipped_cover FROM @sql_equipped_cover;
EXECUTE stmt_equipped_cover;
DEALLOCATE PREPARE stmt_equipped_cover;
