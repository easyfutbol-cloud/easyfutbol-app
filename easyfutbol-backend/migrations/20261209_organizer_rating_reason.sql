-- Notas bajas al organizador con motivo. Migración idempotente.
--
-- organizer_reason: por qué se puso 1-2★ (late, teams, control, attitude, other).
-- organizer_counts: si la nota cuenta en las medias. Una nota de 1-2★ sin motivo
-- se guarda pero no cuenta. Las valoraciones anteriores conservan el 1: la
-- regla se aplica desde ahora.
-- Los valoradores sistemáticos (casi siempre 1★) se calculan al consultar,
-- no se guardan aquí.
SET @sql_feedback_reason = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'match_feedback' AND COLUMN_NAME = 'organizer_reason') > 0,
  'SELECT 1',
  'ALTER TABLE match_feedback
     ADD COLUMN organizer_reason VARCHAR(20) NULL AFTER organizer_rating,
     ADD COLUMN organizer_counts TINYINT(1) NOT NULL DEFAULT 1 AFTER organizer_reason'
);
PREPARE stmt_feedback_reason FROM @sql_feedback_reason;
EXECUTE stmt_feedback_reason;
DEALLOCATE PREPARE stmt_feedback_reason;
