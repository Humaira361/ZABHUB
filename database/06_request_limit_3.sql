
BEGIN;

CREATE OR REPLACE FUNCTION check_partner_request() RETURNS trigger AS $$
BEGIN
  IF (SELECT count(*) FROM users WHERE id IN (NEW.from_user_id, NEW.to_user_id) AND role = 'student') <> 2 THEN
    RAISE EXCEPTION 'Both users must be two different students';
  END IF;
  IF NEW.group_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM group_members WHERE user_id = NEW.to_user_id AND member_role = 'student') THEN
      RAISE EXCEPTION 'That student is already in a group';
    END IF;
    IF EXISTS (SELECT 1 FROM group_members WHERE user_id = NEW.from_user_id AND member_role = 'student') THEN
      RAISE EXCEPTION 'You are already in a group';
    END IF;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM group_members WHERE group_id = NEW.group_id AND user_id = NEW.from_user_id AND member_role = 'student') THEN
      RAISE EXCEPTION 'You are not a member of that group';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM groups g WHERE g.id = NEW.group_id AND g.status = 'open'
                    AND (SELECT count(*) FROM group_members WHERE group_id = g.id AND member_role = 'student') = 2) THEN
      RAISE EXCEPTION 'Your group must be open and have exactly 2 students';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM group_members gm JOIN groups g ON g.id = gm.group_id
                    WHERE gm.user_id = NEW.to_user_id AND gm.member_role = 'student' AND g.status = 'open'
                      AND g.id <> NEW.group_id
                      AND (SELECT count(*) FROM group_members WHERE group_id = g.id AND member_role = 'student') = 2) THEN
      RAISE EXCEPTION 'That student must be in a different open group of 2';
    END IF;
  END IF;
  IF (SELECT count(*) FROM partner_requests WHERE from_user_id = NEW.from_user_id AND status = 'pending') >= 3 THEN
    RAISE EXCEPTION 'You can have at most 3 requests waiting at the same time. Wait for an answer or cancel one first.';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

COMMIT;
