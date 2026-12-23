-- Stage 3A step 2: Bluena in the core (COLLECT-FOLDERS.md §3, trimmed to what is built: collects + user folders + their entries; bundles are NOT built yet).
-- The two fixed rows ('made' = the member's own works, 'collected' = this table) are computed at read time and have no rows here.
-- A collect is ONE kept item of somebody else: a friend's public work, or a picture / work card received in a chat. Keeping is final (no un-collect), the only
-- ways a collect goes are the sender unsending the message it came from (policy A, UNSEND.md / ATTACHMENTS.md) and the work / the file being deleted.
CREATE TABLE collects (
  id                uuid PRIMARY KEY,
  user_id           uuid NOT NULL REFERENCES users(id),
  -- a work (a friend's public one, or the work of a received work card)
  work_id           uuid REFERENCES works(id),
  -- the chat message this copy was made from; the copy is deleted when the sender unsends it (the message is only tombstoned, so the link stays)
  source_message_id uuid REFERENCES messages(id) ON DELETE SET NULL,
  -- a received picture: the sender's file (the sender pays for it, DECISIONS #7)
  media_id          uuid REFERENCES media(id),
  author_id         uuid REFERENCES users(id),
  kind              text NOT NULL,
  title             text NOT NULL DEFAULT '',
  -- art -> jupiter, song -> mercury; a received picture has none ('moon')
  planet            text,
  collected_at      timestamptz NOT NULL DEFAULT now(),
  create_key        text,
  test              boolean NOT NULL DEFAULT false,
  CONSTRAINT collects_kind_chk CHECK (kind IN ('art', 'song', 'image')),
  CONSTRAINT collects_src_chk CHECK ((work_id IS NOT NULL) OR (media_id IS NOT NULL))
);
CREATE UNIQUE INDEX collects_user_work_idx ON collects (user_id, work_id) WHERE work_id IS NOT NULL;
CREATE UNIQUE INDEX collects_user_msg_idx ON collects (user_id, source_message_id) WHERE source_message_id IS NOT NULL;
CREATE UNIQUE INDEX collects_user_key_idx ON collects (user_id, create_key) WHERE create_key IS NOT NULL;
CREATE INDEX collects_user_at_idx ON collects (user_id, collected_at DESC, id DESC);
CREATE INDEX collects_msg_idx ON collects (source_message_id) WHERE source_message_id IS NOT NULL;

-- the member's own folders (user rows); `version` bumps on every change to the folder or its entries (If-Match)
CREATE TABLE collect_folders (
  id         uuid PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id),
  title      text NOT NULL,
  position   integer NOT NULL,
  version    integer NOT NULL DEFAULT 1,
  create_key text,
  test       boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT collect_folders_title_chk CHECK (char_length(title) BETWEEN 1 AND 12)
);
CREATE INDEX collect_folders_user_idx ON collect_folders (user_id, position);
CREATE UNIQUE INDEX collect_folders_key_idx ON collect_folders (user_id, create_key) WHERE create_key IS NOT NULL;

-- one version per member for the LIST of folders (create / delete / reorder)
CREATE TABLE collect_lists (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  version integer NOT NULL DEFAULT 1,
  test    boolean NOT NULL DEFAULT false
);

-- entries of a user folder: a reference to the member's own work OR to one of their collects (never to a smart row). A reference never deletes anything.
CREATE TABLE collect_folder_items (
  id         uuid PRIMARY KEY,
  folder_id  uuid NOT NULL REFERENCES collect_folders(id) ON DELETE CASCADE,
  position   integer NOT NULL,
  work_id    uuid REFERENCES works(id),
  collect_id uuid REFERENCES collects(id) ON DELETE CASCADE,
  added_at   timestamptz NOT NULL DEFAULT now(),
  test       boolean NOT NULL DEFAULT false,
  CONSTRAINT collect_folder_items_one_chk CHECK ((work_id IS NULL) <> (collect_id IS NULL))
);
CREATE UNIQUE INDEX collect_folder_items_work_idx ON collect_folder_items (folder_id, work_id) WHERE work_id IS NOT NULL;
CREATE UNIQUE INDEX collect_folder_items_collect_idx ON collect_folder_items (folder_id, collect_id) WHERE collect_id IS NOT NULL;
CREATE INDEX collect_folder_items_pos_idx ON collect_folder_items (folder_id, position);
