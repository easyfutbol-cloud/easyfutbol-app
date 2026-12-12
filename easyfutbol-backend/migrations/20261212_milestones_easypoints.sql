-- Hitos (antes "logros"): cada hito alcanzado se apunta una vez en el libro de
-- EasyPoints con source_type 'milestone' y source_key "hito:<CODE>".
-- Aplicar ANTES de reiniciar el backend: sin este valor del ENUM, apuntar un
-- hito fallaría (o en modo no estricto se guardaría vacío). Idempotente.
ALTER TABLE easypoints_ledger
  MODIFY source_type ENUM('challenge','streak','purchase','admin','milestone') NOT NULL;
