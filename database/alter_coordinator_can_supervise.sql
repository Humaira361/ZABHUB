-- ALTER file: the coordinator can also be the supervisor of groups (like every supervisor),
-- but he is still NOT a panel member.
-- Run it on a database made from zabhub_projex_schema_final_v5.sql (running it twice does no harm)
--     psql -d zabhub -f alter_coordinator_can_supervise.sql
-- Panels are not touched: trg_panel_head and trg_pm_role still accept only role 'supervisor'.

BEGIN;

-- 1. A group can take a coordinator as its supervisor (a student is still only a student)
CREATE OR REPLACE FUNCTION check_group_member() RETURNS trigger AS $$
DECLARE urole text; gstatus text; n int;
BEGIN
  SELECT role INTO urole FROM users WHERE id = NEW.user_id;
  IF NOT (urole = NEW.member_role OR (NEW.member_role = 'supervisor' AND urole = 'coordinator')) THEN
    RAISE EXCEPTION 'User % is a %, not a %', NEW.user_id, urole, NEW.member_role;
  END IF;
  SELECT status INTO gstatus FROM groups WHERE id = NEW.group_id FOR UPDATE;   -- lock: no two joins at once
  SELECT count(*) INTO n FROM group_members WHERE group_id = NEW.group_id AND member_role = 'student';
  IF NEW.member_role = 'student' THEN
    IF gstatus <> 'open' THEN
      RAISE EXCEPTION 'A student can join only while the group is open (status is %)', gstatus;
    END IF;
    IF n >= 2 THEN RAISE EXCEPTION 'A group has 2 students. A group of 4 is possible only when the coordinator approves a merge of two groups'; END IF;
  ELSE
    -- A supervisor joins ONLY when he accepts the group's request, and only through
    -- confirm_group_supervisor(). A direct INSERT is refused.
    IF coalesce(current_setting('zabhub.confirming', true), '') <> 'on' THEN
      RAISE EXCEPTION 'A supervisor can be added only when he accepts the group (use confirm_group_supervisor)';
    END IF;
    IF gstatus <> 'request_pending' THEN
      RAISE EXCEPTION 'Supervisor can be added only after the group has sent a supervisor request (status is %)', gstatus;
    END IF;
    IF n < 2 THEN RAISE EXCEPTION 'A group needs at least 2 students before it gets a supervisor'; END IF;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

-- 2. A supervisor request can be sent to a coordinator and accepted by him
CREATE OR REPLACE FUNCTION require_can_supervise() RETURNS trigger AS $$
DECLARE uid text;
BEGIN
  EXECUTE format('SELECT ($1).%I::text', TG_ARGV[0]) INTO uid USING NEW;
  IF uid IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users WHERE id::text = uid AND role IN ('supervisor','coordinator')) THEN
    RAISE EXCEPTION '% must belong to a supervisor or the coordinator', TG_ARGV[0];
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sreq_accepted ON supervisor_requests;
CREATE TRIGGER trg_sreq_accepted BEFORE INSERT OR UPDATE ON supervisor_requests
    FOR EACH ROW EXECUTE FUNCTION require_can_supervise('accepted_supervisor_id');

DROP TRIGGER IF EXISTS trg_spref_role ON supervisor_request_preferences;
CREATE TRIGGER trg_spref_role BEFORE INSERT ON supervisor_request_preferences
    FOR EACH ROW EXECUTE FUNCTION require_can_supervise('supervisor_id');

-- 3. When the coordinator shares a document with a group as its supervisor, the students are told too
CREATE OR REPLACE FUNCTION notify_document() RETURNS trigger AS $$
DECLARE urole TEXT;
BEGIN
  SELECT role INTO urole FROM users WHERE id = NEW.uploaded_by;
  IF NEW.recipient_id IS NOT NULL THEN
    INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    VALUES (NEW.recipient_id, 'document_shared', 'New document', left(NEW.title, 250), '/documents', 'document', NEW.id);
  ELSIF NEW.group_id IS NULL AND urole = 'coordinator' THEN
    INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
      SELECT s, 'document_shared', 'Coordinator shared a document', left(NEW.title, 250), '/documents', 'document', NEW.id
        FROM audience_students(NEW.audience_batch, NEW.audience_campus) s;
  ELSIF NEW.group_id IS NOT NULL AND urole IN ('supervisor','coordinator') THEN
    INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
      SELECT user_id, 'document_shared', 'Supervisor shared a document', left(NEW.title, 250), '/documents', 'document', NEW.id
        FROM group_members WHERE group_id = NEW.group_id AND member_role = 'student';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

COMMIT;
