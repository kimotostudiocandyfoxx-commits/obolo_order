-- The menus (masks, full masks, animals / ears, glasses shapes) grow often. They are validated by the server from one list in code
-- (packages/core-types/src/profile.ts), so the database must not hard-code them: drop the glasses id list check from 0007.
-- (avatar_id and ears_id have no list check; ears_id keeps its shape check from 0008.) Same rule for glasses_id as ears_id: a short slug.
ALTER TABLE users DROP CONSTRAINT users_glasses_chk;
ALTER TABLE users ADD CONSTRAINT users_glasses_chk CHECK (glasses_id IS NULL OR glasses_id ~ '^[a-z0-9][a-z0-9-]{1,23}$');
