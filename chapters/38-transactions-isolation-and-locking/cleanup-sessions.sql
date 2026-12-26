-- Deletes only this exercise's committed, standalone schema.
BEGIN;
SET LOCAL lock_timeout = '3s';
DROP SCHEMA IF EXISTS desk_ch38_sessions CASCADE;
COMMIT;
