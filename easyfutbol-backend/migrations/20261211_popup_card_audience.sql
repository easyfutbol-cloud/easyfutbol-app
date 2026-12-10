-- Popups solo para quien tenga una carta concreta (p. ej. la Founders).
-- Migración idempotente. Aplicar ANTES de reiniciar el backend: /popups/active
-- lee la columna nueva.
--
-- app_popups.audience_card_key: card_key de user_weekly_cards (NULL = sin filtro).
SET @sql_popup_card = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'app_popups' AND COLUMN_NAME = 'audience_card_key') > 0,
  'SELECT 1',
  'ALTER TABLE app_popups ADD COLUMN audience_card_key VARCHAR(40) NULL AFTER audience_locations'
);
PREPARE stmt_popup_card FROM @sql_popup_card;
EXECUTE stmt_popup_card;
DEALLOCATE PREPARE stmt_popup_card;
