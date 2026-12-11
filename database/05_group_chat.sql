
BEGIN;

CREATE TABLE IF NOT EXISTS group_messages (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    group_id    BIGINT       NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    sender_id   BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    kind        VARCHAR(10)  NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'system')),
    body        VARCHAR(1000) NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_group_messages_group ON group_messages(group_id, id);

CREATE OR REPLACE FUNCTION add_group_join_message() RETURNS trigger AS $$
DECLARE who TEXT; names TEXT;
BEGIN
  SELECT full_name INTO who FROM users WHERE id = NEW.user_id;
  IF NEW.member_role = 'supervisor' THEN
    INSERT INTO group_messages(group_id, kind, body)
    VALUES (NEW.group_id, 'system', 'Supervisor ' || who || ' joined the group');
  ELSIF NOT EXISTS (SELECT 1 FROM group_messages WHERE group_id = NEW.group_id) THEN

    SELECT string_agg(u.full_name, ' and ' ORDER BY u.full_name) INTO names
      FROM group_members gm JOIN users u ON u.id = gm.user_id
     WHERE gm.group_id = NEW.group_id AND gm.member_role = 'student';
    INSERT INTO group_messages(group_id, kind, body)
    VALUES (NEW.group_id, 'system', 'Group created: ' || names);
  ELSIF NEW.joined_at > (SELECT min(joined_at) FROM group_members
                          WHERE group_id = NEW.group_id AND member_role = 'student') THEN
    INSERT INTO group_messages(group_id, kind, body)
    VALUES (NEW.group_id, 'system', who || ' joined the group');
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_group_join_message ON group_members;
CREATE TRIGGER trg_group_join_message AFTER INSERT ON group_members
    FOR EACH ROW EXECUTE FUNCTION add_group_join_message();

CREATE OR REPLACE FUNCTION add_supervisor_request_message() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO group_messages(group_id, kind, body)
    VALUES (NEW.group_id, 'system', 'Supervisor request sent (attempt ' || NEW.attempt_number || ')');
  ELSIF NEW.status IN ('REJECTED', 'OPEN_POOL', 'CANCELLED') AND OLD.status = 'PENDING' THEN
    INSERT INTO group_messages(group_id, kind, body)
    VALUES (NEW.group_id, 'system', 'The supervisor request ended without a supervisor');
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sreq_message_ins ON supervisor_requests;
CREATE TRIGGER trg_sreq_message_ins AFTER INSERT ON supervisor_requests
    FOR EACH ROW EXECUTE FUNCTION add_supervisor_request_message();
DROP TRIGGER IF EXISTS trg_sreq_message_upd ON supervisor_requests;
CREATE TRIGGER trg_sreq_message_upd AFTER UPDATE OF status ON supervisor_requests
    FOR EACH ROW EXECUTE FUNCTION add_supervisor_request_message();

INSERT INTO group_messages(group_id, kind, body, created_at)
SELECT g.id, 'system',
       'Group created: ' || (SELECT string_agg(u.full_name, ' and ' ORDER BY u.full_name)
                               FROM group_members gm JOIN users u ON u.id = gm.user_id
                              WHERE gm.group_id = g.id AND gm.member_role = 'student'),
       g.created_at
  FROM groups g
 WHERE g.status NOT IN ('dissolved', 'merged')
   AND EXISTS (SELECT 1 FROM group_members WHERE group_id = g.id AND member_role = 'student')
   AND NOT EXISTS (SELECT 1 FROM group_messages WHERE group_id = g.id);

COMMIT;
