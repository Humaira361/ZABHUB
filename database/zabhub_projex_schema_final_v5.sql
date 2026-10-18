-- =====================================================================
--  ZABHUB + PROJEX : FINAL DATABASE SCHEMA (v3)  (student side + coordinator side)
--  FYP-I + FYP-II          PostgreSQL 15+ with the pgvector extension
--  Owner : ZabHub group    For : merge with the Projex (supervisor) schema
-- =====================================================================
--  HOW TO RUN (on an EMPTY database)
--    createdb fyp_platform
--    psql -d fyp_platform -f zabhub_schema_final.sql
--  pgvector is needed (Docker image pgvector/pgvector:pg16 has it).
--  To change something later, write a small ALTER file. Do not re-run this.
--
--  ROLES: student, supervisor, coordinator (no separate panel account;
--  panel members are supervisors that the coordinator puts on a defence).
--
--  GROUP RULES
--    - v2 changes: student e-mail must be bscsXXXXXXX / bsseXXXXXXX @szabist.pk with a
--      7-digit ZAB ID; roles change only through the coordinator hand-over (e-mail
--      confirmed by the new person); deleting a student account dissolves his open
--      group and notifies the partner; the 2-or-4 size rule also covers DELETE.
--    - A group has 2 STUDENTS (made through Partner Finder); 4 only after a merge, never 1 or 3. A student is in
--      only one group.
--    - A group of 4 exists only when the COORDINATOR APPROVES a merge of two
--      groups (the panel allowed 2 groups for one big project). Students send
--      a merge request, the coordinator decides:
--          SELECT request_group_merge(student_id, other_group_id, reason);
--          SELECT approve_group_merge(request_id, coordinator_id, note);
--          SELECT reject_group_merge(request_id, coordinator_id, note);
--      Group A keeps its id and group number. Group B gets status 'merged'
--      (groups.merged_into = A) and its students (and supervisor, if A has
--      none) move to A. Only groups that have no weekly work yet can merge.
--      Projex can give the merged group a new number: UPDATE groups SET group_code.
--    - The SUPERVISOR is also stored in group_members (member_role =
--      'supervisor') but only to supervise/guide. He is NOT a team member:
--      he is not counted in the students and never a partner.
--    - groups.status : open -> request_pending -> confirmed -> completed
--                      (dissolved = group broken up, merged = joined another group)
--      open            no supervisor request has been sent yet
--      request_pending a supervisor request is out, nobody can join
--      confirmed       supervisor accepted, group is locked, only the
--                      coordinator may change membership
--    - groups.id is only the INTERNAL key (never shown to students).
--      groups.group_code is the number students see (e.g. 512 = group 12 of
--      panel 5). It is NULL when the group is formed through Partner Finder
--      and stays NULL until PROJEX forms the panels and sets it:
--          UPDATE groups SET group_code = '512' WHERE id = ...;
--      ZabHub never creates or changes it, it only shows it
--      ("Not assigned yet" while NULL). Students get a notification when it is set.
--
--  SUPERVISOR REQUEST FLOW (section 10b, ready-made functions)
--    1. send_supervisor_request(group, student, idea1 title, idea1 text, idea2 title,
--       idea2 text, ARRAY[sup1, sup2, sup3])   group must be 'open'
--         -> groups.status becomes 'request_pending' (nobody can join, nobody is added)
--         -> choice 1 is 'holding' the request, 2 and 3 are 'waiting'
--         -> attempt 1 expires after 48 h, attempt 2 after 24 h
--         -> students and supervisor 1 get a notification
--    2. accept_supervisor_request(request, supervisor, idea_no, domain)
--         -> the supervisor joins the SAME group record (confirm_group_supervisor),
--            group becomes 'confirmed', the accepted idea becomes the group project
--    3. decline_supervisor_request(request, supervisor)
--         -> the request moves to the next choice; after the last choice it is REJECTED
--            (attempt 1: group is 'open' again and may send attempt 2) or
--            OPEN_POOL (attempt 2: group is 'open', the coordinator places it)
--    4. expire_supervisor_requests()  -> run every few minutes by a scheduled job
--    5. If a student leaves while the request is out, the group goes back to 'open'
--       and the request becomes CANCELLED automatically.
--    - After the final defence: UPDATE groups SET status = 'completed'.
--      A trigger copies the project into archive_projects (unpublished).
--    - Supervisor creates weekly work: INSERT INTO weekly_tasks (supervisor
--      must be the group's supervisor, checked by a trigger).
--    - Supervisor verifies evidence / logs by UPDATE on evidence_submissions,
--      targets and weekly_logs (reviewed_by, verified_by, confirmed_by).
--    - Projex tables point to users(id) and groups(id).
--
--  v4: supervisor sign-up follows the coordinator's list (see SIGN-UP RULE). Department is
--      checked (BSCS or BSSE) and the name and department are copied from the list.
--  v3: no refresh_tokens / audit_logs / user_activity tables (not needed).
--      Notifications are created by the database itself (triggers in section 10c).
--
--  WEEKLY TASK AND WEEKLY LOG
--    - The supervisor gives the group a weekly task. The two students decide
--      between themselves who does which part (task_assignments.part_description)
--      and write comments (task_comments), so the coordinator can see who did what.
--    - Only the group's supervisor can mark a weekly task as done
--      (weekly_tasks.completed_by / completed_at, checked by a trigger).
--    - The weekly log follows the coordinator's layout and is built BY ITSELF:
--        one line per weekly task, with its date (the day the supervisor marked it
--        done, or the due date while it is open), and under each line what every
--        member did, with his comments.
--      It is refreshed automatically when a task is given, a part is assigned or
--      changed, a comment is written, or the supervisor marks the task done.
--      Once the supervisor confirms the log it is locked.
--      generate_weekly_logs_for_week(week_start) can also be run once a week
--      (scheduled job) so every confirmed group gets its log, even in a week
--      without a task. View v_weekly_log_detail shows it to the coordinator.
--
--  SIGN-UP RULE  (no e-mail verification code)
--    STUDENTS are NOT imported. A student signs up with his own official ZAB
--    e-mail, which looks like  bscs2312420@szabist.pk  (program + ZAB ID).
--    The domain must be in student_email_domains and the part before @ must
--    end with the ZAB ID typed by the student. ZAB ID, program, batch and
--    campus are typed by the student.
--    SUPERVISORS (panel members are supervisors) and the COORDINATOR are loaded by
--    the coordinator into valid_zab_ids: ZAB ID (staff ID), full name, e-mail, role,
--    department (BSCS or BSSE, in the column program) and campus.
--    Their sign-up works only if ZAB ID + campus + e-mail match an unregistered
--    row; the ROLE comes from that row, and the FULL NAME and DEPARTMENT are copied
--    from that row (what the person types for them is ignored). valid_zab_ids.is_registered becomes TRUE
--    when the account is created (a trigger does this) and FALSE again if it is deleted.
--    There is NO forgot-password / reset-password feature.
--
--  GROUP SIZE: a group has exactly 2 students or (after a coordinator-approved
--    merge) exactly 4. 1 or 3 is never allowed (checked by a trigger).
-- =====================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS vector;   -- embeddings (Sentence-BERT)

-- =====================================================================
-- 0. HELPER FUNCTIONS
-- =====================================================================
CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$ LANGUAGE plpgsql;

-- Coordinator-only columns:  require_role('<column>', '<role>')
CREATE FUNCTION require_role() RETURNS trigger AS $$
DECLARE uid text;
BEGIN
  EXECUTE format('SELECT ($1).%I::text', TG_ARGV[0]) INTO uid USING NEW;
  IF uid IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users WHERE id::text = uid AND role = TG_ARGV[1]) THEN
    RAISE EXCEPTION '% must belong to a % user', TG_ARGV[0], TG_ARGV[1];
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

-- =====================================================================
-- 1. SHARED CORE (login / sign-up, groups, notifications)
-- =====================================================================

-- 1.1 Campuses allowed in login / sign-up
CREATE TABLE campuses (name VARCHAR(50) PRIMARY KEY);
INSERT INTO campuses (name) VALUES ('Karachi'), ('Hyderabad'), ('Gharo');

-- 1.2 Staff list loaded by the coordinator (CSV): supervisors (panel members too)
--     and coordinators. Their signup is allowed only for rows present here and the
--     ROLE comes from this table. Students are NOT in this table (see 1.2b).
CREATE TABLE valid_zab_ids (
    zab_id        VARCHAR(20)  PRIMARY KEY,
    full_name     VARCHAR(120) NOT NULL,
    email         VARCHAR(255) NOT NULL,            -- official e-mail
    role          VARCHAR(20)  NOT NULL
                  CHECK (role IN ('supervisor','coordinator')),
    program       VARCHAR(50),                      -- department of a supervisor: BSCS or BSSE
    batch         VARCHAR(20),
    campus        VARCHAR(50)  NOT NULL DEFAULT 'Karachi' REFERENCES campuses(name),
    is_registered BOOLEAN      NOT NULL DEFAULT FALSE,   -- TRUE once the account is created
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT chk_supervisor_department CHECK (role <> 'supervisor' OR coalesce(program, '') IN ('BSCS','BSSE'))
);
CREATE UNIQUE INDEX uq_valid_zab_email ON valid_zab_ids (lower(email));

-- 1.2b Students sign up themselves with an official ZAB e-mail like bscs2312420@szabist.pk.
--      Only these domains are accepted; the part before @ must end with the student's ZAB ID.
CREATE TABLE student_email_domains (
    domain  VARCHAR(100) PRIMARY KEY            -- lower case, e.g. 'szabist.pk'
);
INSERT INTO student_email_domains(domain) VALUES ('szabist.pk');

-- 1.3 Accounts. Passwords only as a hash (bcrypt/argon2).
CREATE TABLE users (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    zab_id              VARCHAR(20)  NOT NULL UNIQUE,    -- staff: must exist in valid_zab_ids; students: typed by the student
    email               VARCHAR(255) NOT NULL,
    full_name           VARCHAR(120) NOT NULL,
    campus              VARCHAR(50)  NOT NULL REFERENCES campuses(name),   -- login = ZAB ID + campus + password
    program             VARCHAR(50),                    -- staff: copied from valid_zab_ids; student: typed
    batch               VARCHAR(20),                    -- staff: copied from valid_zab_ids; student: typed
    photo_path          VARCHAR(500),
    password_hash       VARCHAR(255) NOT NULL,
    role                VARCHAR(20)  NOT NULL
                        CHECK (role IN ('student','supervisor','coordinator')),
    is_active           BOOLEAN      NOT NULL DEFAULT TRUE,
    failed_login_count  INT          NOT NULL DEFAULT 0,
    locked_until        TIMESTAMPTZ,                    -- brute-force lockout
    last_login_at       TIMESTAMPTZ,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_users_role ON users(role);
CREATE UNIQUE INDEX uq_users_email ON users (lower(email));
CREATE TRIGGER trg_users_upd BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Sign-up rules. Student: ZAB e-mail domain. Supervisor / coordinator: must match the coordinator's list.
CREATE FUNCTION check_user_matches_registry() RETURNS trigger AS $$
DECLARE v valid_zab_ids%ROWTYPE; dom text; loc text;
BEGIN
  IF NEW.role = 'student' THEN
    dom := lower(split_part(NEW.email, '@', 2));
    loc := lower(split_part(NEW.email, '@', 1));
    IF NOT EXISTS (SELECT 1 FROM student_email_domains WHERE domain = dom) THEN
      RAISE EXCEPTION 'Students must sign up with their official ZAB e-mail';
    END IF;
    -- bscs2312420@szabist.pk or bsse2312420@szabist.pk : bscs / bsse + the 7-digit ZAB ID
    IF NEW.zab_id !~ '^[0-9]{7}$' THEN
      RAISE EXCEPTION 'A student ZAB ID is 7 digits (e.g. 2312420)';
    END IF;
    IF loc NOT IN ('bscs' || NEW.zab_id, 'bsse' || NEW.zab_id) THEN
      RAISE EXCEPTION 'The ZAB ID does not match the ZAB e-mail (bscsXXXXXXX or bsseXXXXXXX @szabist.pk)';
    END IF;
    IF EXISTS (SELECT 1 FROM valid_zab_ids WHERE zab_id = NEW.zab_id) THEN
      RAISE EXCEPTION 'This ZAB ID belongs to staff';
    END IF;
    RETURN NEW;
  END IF;

  SELECT * INTO v FROM valid_zab_ids WHERE zab_id = NEW.zab_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ZAB ID % is not in the official list', NEW.zab_id; END IF;
  IF v.is_registered THEN RAISE EXCEPTION 'ZAB ID % is already registered', NEW.zab_id; END IF;
  IF v.role <> NEW.role OR v.campus <> NEW.campus OR lower(v.email) <> lower(NEW.email) THEN
    RAISE EXCEPTION 'Role, campus or e-mail does not match the official list';
  END IF;
  -- the coordinator's list is the truth for name, department, batch and e-mail
  NEW.full_name := v.full_name;
  NEW.program   := v.program;
  NEW.batch     := v.batch;
  NEW.email     := v.email;       -- spelling / case exactly as in the list
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_users_registry BEFORE INSERT ON users FOR EACH ROW EXECUTE FUNCTION check_user_matches_registry();

-- A role can never be changed with a plain UPDATE. The only way is confirm_coordinator_transfer()
-- (see 1.3b), which switches this setting on for its own transaction.
CREATE FUNCTION guard_role_change() RETURNS trigger AS $$
BEGIN
  IF coalesce(current_setting('zabhub.role_change', true), '') <> 'on' THEN
    RAISE EXCEPTION 'A role cannot be changed directly. Use the coordinator transfer';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_users_role_guard BEFORE UPDATE OF role ON users
    FOR EACH ROW WHEN (OLD.role IS DISTINCT FROM NEW.role) EXECUTE FUNCTION guard_role_change();

-- is_registered turns TRUE when a staff account is created, and back to FALSE if the account is deleted
CREATE FUNCTION sync_registered() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE valid_zab_ids SET is_registered = FALSE WHERE zab_id = OLD.zab_id;
    RETURN OLD;
  END IF;
  UPDATE valid_zab_ids SET is_registered = TRUE WHERE zab_id = NEW.zab_id;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_users_registered AFTER INSERT ON users FOR EACH ROW EXECUTE FUNCTION sync_registered();
CREATE TRIGGER trg_users_unregister AFTER DELETE ON users FOR EACH ROW EXECUTE FUNCTION sync_registered();

-- Deleting a student account: his open group (2 students) is dissolved and the partner is
-- told. A confirmed / merged / finished group cannot lose a member this way (the coordinator
-- changes those groups first).
CREATE FUNCTION handle_student_delete() RETURNS trigger AS $$
DECLARE gid BIGINT; st TEXT;
BEGIN
  IF OLD.role <> 'student' THEN RETURN OLD; END IF;
  SELECT group_id INTO gid FROM group_members WHERE user_id = OLD.id AND member_role = 'student';
  IF NOT FOUND THEN RETURN OLD; END IF;
  SELECT status INTO st FROM groups WHERE id = gid FOR UPDATE;
  IF st NOT IN ('open','request_pending') OR EXISTS (SELECT 1 FROM groups WHERE merged_into = gid) THEN
    RAISE EXCEPTION 'This student is in a % / merged group. The coordinator must change the group first', st;
  END IF;
  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    SELECT user_id, 'group_dissolved', 'Group dissolved',
           'Your partner''s account was removed, so the group is dissolved. You can find a new partner.',
           '/partner-finder', 'group', gid
      FROM group_members WHERE group_id = gid AND member_role = 'student' AND user_id <> OLD.id;
  DELETE FROM group_members WHERE group_id = gid;
  UPDATE groups SET status = 'dissolved' WHERE id = gid;
  RETURN OLD;
END $$ LANGUAGE plpgsql;

-- 1.3b Coordinator hand-over.
--   The FIRST coordinator of a campus is inserted by the ZabHub team into valid_zab_ids
--   (role 'coordinator'); he then signs up like any other staff member.
--   After that only the coordinator himself can hand over:
--     1. request_coordinator_transfer(old_coord_id, new_user_id, sha256_of_token)
--        -> the backend e-mails the RAW token to the new person's official e-mail
--     2. confirm_coordinator_transfer(sha256_of_token, acting_user_id)
--        -> the new person confirms with the token; only then do the roles switch
--           (old coordinator becomes a supervisor, new one becomes the coordinator).
CREATE TABLE coordinator_transfers (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    from_user_id  BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    to_user_id    BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash    VARCHAR(128) NOT NULL UNIQUE,
    status        VARCHAR(12)  NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','completed','cancelled')),
    expires_at    TIMESTAMPTZ  NOT NULL DEFAULT now() + interval '2 days',
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    completed_at  TIMESTAMPTZ,
    CHECK (from_user_id <> to_user_id)
);
CREATE UNIQUE INDEX ux_one_pending_transfer ON coordinator_transfers(from_user_id) WHERE status = 'pending';

CREATE FUNCTION request_coordinator_transfer(p_from BIGINT, p_to BIGINT, p_token_hash VARCHAR)
RETURNS BIGINT AS $$
DECLARE tid BIGINT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_from AND role = 'coordinator') THEN
    RAISE EXCEPTION 'Only the coordinator can hand over the role';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM users f JOIN users t ON t.campus = f.campus
                  WHERE f.id = p_from AND t.id = p_to AND t.role = 'supervisor') THEN
    RAISE EXCEPTION 'The new coordinator must be a supervisor of the same campus';
  END IF;
  UPDATE coordinator_transfers SET status = 'cancelled' WHERE from_user_id = p_from AND status = 'pending';
  INSERT INTO coordinator_transfers(from_user_id, to_user_id, token_hash)
       VALUES (p_from, p_to, p_token_hash) RETURNING id INTO tid;
  RETURN tid;
END $$ LANGUAGE plpgsql;

CREATE FUNCTION confirm_coordinator_transfer(p_token_hash VARCHAR, p_acting_user BIGINT)
RETURNS VOID AS $$
DECLARE r coordinator_transfers%ROWTYPE;
BEGIN
  SELECT * INTO r FROM coordinator_transfers WHERE token_hash = p_token_hash AND status = 'pending' FOR UPDATE;
  IF NOT FOUND OR r.expires_at < now() THEN RAISE EXCEPTION 'The link is invalid or has expired'; END IF;
  IF r.to_user_id <> p_acting_user THEN RAISE EXCEPTION 'This link is not for you'; END IF;
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = r.from_user_id AND role = 'coordinator') THEN
    RAISE EXCEPTION 'The person who sent this is not the coordinator any more';
  END IF;
  PERFORM set_config('zabhub.role_change', 'on', true);
  UPDATE users SET role = 'supervisor'  WHERE id = r.from_user_id;
  UPDATE users SET role = 'coordinator' WHERE id = r.to_user_id;
  PERFORM set_config('zabhub.role_change', 'off', true);
  -- keep the official list in step (a future sign-up / re-registration reads it)
  UPDATE valid_zab_ids SET role = 'supervisor'  WHERE zab_id = (SELECT zab_id FROM users WHERE id = r.from_user_id);
  UPDATE valid_zab_ids SET role = 'coordinator' WHERE zab_id = (SELECT zab_id FROM users WHERE id = r.to_user_id);
  UPDATE coordinator_transfers SET status = 'completed', completed_at = now() WHERE id = r.id;
END $$ LANGUAGE plpgsql;


-- 1.5 Groups
CREATE TABLE groups (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    group_code  VARCHAR(20) UNIQUE,      -- set by Projex when the panel is formed (e.g. '512'); NULL before that
    name        VARCHAR(100),
    current_fyp_stage VARCHAR(10) NOT NULL DEFAULT 'FYP-1' CHECK (current_fyp_stage IN ('FYP-1','FYP-2')),
    status      VARCHAR(20) NOT NULL DEFAULT 'open'
                CHECK (status IN ('open','request_pending','confirmed','completed','dissolved','merged')),
    merged_into BIGINT REFERENCES groups(id),   -- set on the group that joined another group (see group_merge_requests)
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tell the students their group number when Projex sets it
CREATE FUNCTION notify_group_code() RETURNS trigger AS $$
BEGIN
  IF NEW.group_code IS NOT NULL AND NEW.group_code IS DISTINCT FROM OLD.group_code THEN
    INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
      SELECT user_id, 'group_number_assigned', 'Your group number',
             'Your group number is ' || NEW.group_code || '.', '/my-group', 'group', NEW.id
        FROM group_members WHERE group_id = NEW.id AND member_role = 'student';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

-- Students (2-4) and the group's supervisor.
CREATE TABLE group_members (
    group_id     BIGINT      NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    user_id      BIGINT      NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
    member_role  VARCHAR(12) NOT NULL CHECK (member_role IN ('student','supervisor')),
    joined_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (group_id, user_id)
);
-- a student is in only ONE group; a supervisor can supervise many groups
CREATE UNIQUE INDEX ux_one_group_per_student ON group_members(user_id) WHERE member_role = 'student';
-- a group has only ONE supervisor
CREATE UNIQUE INDEX ux_one_supervisor_per_group ON group_members(group_id) WHERE member_role = 'supervisor';
CREATE INDEX idx_gm_user ON group_members(user_id);

CREATE FUNCTION check_group_member() RETURNS trigger AS $$
DECLARE urole text; gstatus text; n int;
BEGIN
  SELECT role INTO urole FROM users WHERE id = NEW.user_id;
  IF urole IS DISTINCT FROM NEW.member_role THEN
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
CREATE TRIGGER trg_group_member BEFORE INSERT ON group_members FOR EACH ROW EXECUTE FUNCTION check_group_member();

-- Safety net: when a transaction ends, a group may have 0 (dissolved / merged), 2 or 4 students. Never 1 or 3.
CREATE FUNCTION check_group_size() RETURNS trigger AS $$
DECLARE n int; gid bigint;
BEGIN
  gid := CASE WHEN TG_OP = 'DELETE' THEN OLD.group_id ELSE NEW.group_id END;
  SELECT count(*) INTO n FROM group_members WHERE group_id = gid AND member_role = 'student';
  IF n NOT IN (0, 2, 4) THEN
    RAISE EXCEPTION 'A group must have 2 or 4 students (group % would have %)', gid, n;
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER trg_group_size AFTER INSERT OR UPDATE OF group_id OR DELETE ON group_members
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_group_size();

-- 1.6 Notifications (lookup table of types: a new type needs no ALTER TABLE)
CREATE TABLE notification_types (
    type_code   VARCHAR(40) PRIMARY KEY,
    description VARCHAR(150) NOT NULL
);

CREATE TABLE notifications (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type        VARCHAR(40)  NOT NULL REFERENCES notification_types(type_code),
    title       VARCHAR(120) NOT NULL,
    message     VARCHAR(300) NOT NULL,
    link        VARCHAR(255),                -- screen opened on click, e.g. '/my-group'
    entity_type VARCHAR(40),                 -- e.g. 'group', 'partner_request'
    entity_id   BIGINT,
    is_read     BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_notif_user_unread ON notifications(user_id, is_read, created_at DESC);
CREATE TRIGGER trg_users_student_delete BEFORE DELETE ON users
    FOR EACH ROW EXECUTE FUNCTION handle_student_delete();
CREATE TRIGGER trg_group_code_notify AFTER UPDATE OF group_code ON groups
    FOR EACH ROW EXECUTE FUNCTION notify_group_code();


-- =====================================================================
-- 2. STUDENT PROFILE + PARTNER FINDER
-- =====================================================================
CREATE TABLE student_profiles (
    user_id            BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    bio                VARCHAR(160),
    domains            TEXT[]  NOT NULL DEFAULT '{}',      -- max 3
    skills             TEXT[]  NOT NULL DEFAULT '{}',      -- max 10
    tools              TEXT[]  NOT NULL DEFAULT '{}',      -- max 10
    is_visible         BOOLEAN NOT NULL DEFAULT TRUE,
    profile_completed  BOOLEAN NOT NULL DEFAULT FALSE,
    embedding          vector(384),                        -- Sentence-BERT, filled later
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_domains_max CHECK (cardinality(domains) <= 3),
    CONSTRAINT chk_skills_max  CHECK (cardinality(skills)  <= 10),
    CONSTRAINT chk_tools_max   CHECK (cardinality(tools)   <= 10),
    CONSTRAINT chk_profile_min CHECK (
        NOT profile_completed OR (cardinality(domains) >= 1 AND cardinality(skills) >= 1))
);
CREATE INDEX idx_profile_skills  ON student_profiles USING GIN (skills);
CREATE INDEX idx_profile_domains ON student_profiles USING GIN (domains);
CREATE TRIGGER trg_prof_upd BEFORE UPDATE ON student_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Dropdown options for the profile form (students may also type their own)
CREATE TABLE expertise_options (
    id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category  VARCHAR(10) NOT NULL CHECK (category IN ('domain','skill','tool')),
    label     VARCHAR(80) NOT NULL,
    UNIQUE (category, label)
);

-- Partner requests. group_id NULL = request to become partners (forms a new group of 2).
--   group_id set  = the sender is in an open group of 2 and asks a student who is ALSO in an
--                   open group of 2 to join forces. Accepting does not move anybody: it opens a
--                   group_merge_request that the COORDINATOR approves (result: 4 students).
--                   A single 3rd member is never possible.
CREATE TABLE partner_requests (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    from_user_id  BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    to_user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    group_id      BIGINT REFERENCES groups(id) ON DELETE CASCADE,     -- sender's group (merge invitation), NULL = normal request
    message       VARCHAR(300),
    status        VARCHAR(15) NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','accepted','declined','cancelled')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    responded_at  TIMESTAMPTZ,
    CHECK (from_user_id <> to_user_id)
);
-- only one pending request between the same two students (either direction)
CREATE UNIQUE INDEX uq_partner_pending_pair ON partner_requests
    (LEAST(from_user_id, to_user_id), GREATEST(from_user_id, to_user_id)) WHERE status = 'pending';
CREATE INDEX idx_partner_to   ON partner_requests(to_user_id, status);
CREATE INDEX idx_partner_from ON partner_requests(from_user_id, status);

CREATE FUNCTION check_partner_request() RETURNS trigger AS $$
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
    -- merge invitation: both students must be in different OPEN groups of exactly 2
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
  IF (SELECT count(*) FROM partner_requests WHERE from_user_id = NEW.from_user_id AND status = 'pending') >= 5 THEN
    RAISE EXCEPTION 'At most 5 pending requests are allowed';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_check_pr BEFORE INSERT ON partner_requests FOR EACH ROW EXECUTE FUNCTION check_partner_request();

-- ---------------------------------------------------------------------
-- 2.1 GROUP FUNCTIONS (call these from the backend: one transaction each)
-- ---------------------------------------------------------------------
-- Receiver accepts a request: a new group of 2 students is created.
-- Every other pending request of both students is cancelled.
CREATE FUNCTION accept_partner_request(p_request_id BIGINT, p_acting_user BIGINT) RETURNS BIGINT AS $$
DECLARE r partner_requests%ROWTYPE; gid BIGINT;
BEGIN
  SELECT * INTO r FROM partner_requests WHERE id = p_request_id AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found or no longer pending'; END IF;
  IF r.to_user_id <> p_acting_user THEN RAISE EXCEPTION 'Only the receiver can accept this request'; END IF;

  IF r.group_id IS NOT NULL THEN
    -- merge invitation: nobody moves now, the coordinator decides (request_group_merge notifies him)
    SELECT group_id INTO gid FROM group_members WHERE user_id = r.to_user_id AND member_role = 'student';
    IF NOT FOUND THEN RAISE EXCEPTION 'You are not in a group any more'; END IF;
    PERFORM request_group_merge(r.from_user_id, gid, coalesce(r.message, 'Two groups want to work together'));
    UPDATE partner_requests SET status = 'accepted', responded_at = now() WHERE id = p_request_id;
    RETURN r.group_id;
  END IF;

  IF EXISTS (SELECT 1 FROM group_members WHERE user_id IN (r.from_user_id, r.to_user_id) AND member_role = 'student') THEN
    RAISE EXCEPTION 'One of the two students is already in a group';
  END IF;

  INSERT INTO groups DEFAULT VALUES RETURNING id INTO gid;
  INSERT INTO group_members(group_id, user_id, member_role)
    VALUES (gid, r.from_user_id, 'student'), (gid, r.to_user_id, 'student');

  UPDATE partner_requests SET status = 'accepted', responded_at = now() WHERE id = p_request_id;
  UPDATE partner_requests SET status = 'cancelled', responded_at = now()
   WHERE status = 'pending' AND id <> p_request_id
     AND (from_user_id IN (r.from_user_id, r.to_user_id) OR to_user_id IN (r.from_user_id, r.to_user_id));

  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
  VALUES (r.from_user_id, 'partner_request_accepted', 'Request accepted',
          'Your request was accepted. Your group is ready.', '/my-group', 'group', gid);
  RETURN gid;
END $$ LANGUAGE plpgsql;

-- A student leaves his group (before the supervisor has confirmed).
--   open             -> member removed; if fewer than 2 students remain the group is dissolved
--   request_pending  -> member removed, group goes back to 'open' (Projex cancels its request row);
--                       fewer than 2 students left -> dissolved
--   confirmed        -> not allowed here, only the coordinator changes a confirmed group
-- Returns: 'left', 'request_cancelled_group_open' or 'group_dissolved'
CREATE FUNCTION leave_group(p_user_id BIGINT) RETURNS TEXT AS $$
DECLARE gid BIGINT; st TEXT; n INT; result TEXT := 'left';
BEGIN
  SELECT group_id INTO gid FROM group_members WHERE user_id = p_user_id AND member_role = 'student';
  IF NOT FOUND THEN RAISE EXCEPTION 'You are not in a group'; END IF;
  SELECT status INTO st FROM groups WHERE id = gid FOR UPDATE;
  IF EXISTS (SELECT 1 FROM groups WHERE merged_into = gid) THEN
    RAISE EXCEPTION 'This is a merged group. Only the coordinator can change its members';
  END IF;
  IF st = 'confirmed' THEN
    RAISE EXCEPTION 'The group is confirmed. Only the coordinator can change its members';
  ELSIF st NOT IN ('open','request_pending') THEN
    RAISE EXCEPTION 'The group is %, you cannot leave it', st;
  END IF;

  DELETE FROM group_members WHERE group_id = gid AND user_id = p_user_id;
  SELECT count(*) INTO n FROM group_members WHERE group_id = gid AND member_role = 'student';

  IF n < 2 THEN
    INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
      SELECT user_id, 'group_dissolved', 'Group dissolved',
             'Your partner left, so the group is dissolved. You can find a new partner.', '/partner-finder', 'group', gid
        FROM group_members WHERE group_id = gid AND member_role = 'student';
    DELETE FROM group_members WHERE group_id = gid;           -- the last student becomes free
    UPDATE groups SET status = 'dissolved' WHERE id = gid;
    result := 'group_dissolved';
  ELSE
    IF st = 'request_pending' THEN
      UPDATE groups SET status = 'open' WHERE id = gid;
      result := 'request_cancelled_group_open';
    END IF;
    INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
      SELECT user_id, 'group_member_left', 'A member left',
             'A member left your group.', '/my-group', 'group', gid
        FROM group_members WHERE group_id = gid AND member_role = 'student';
  END IF;
  RETURN result;
END $$ LANGUAGE plpgsql;

-- Used by Projex when a supervisor ACCEPTS a group: adds the supervisor to the
-- group (as supervisor, not as a team member), confirms the group (locks it),
-- and saves the accepted idea as the group's project.
CREATE FUNCTION confirm_group_supervisor(p_group_id BIGINT, p_supervisor_id BIGINT,
                                         p_title VARCHAR, p_description TEXT, p_domain VARCHAR)
RETURNS VOID AS $$
BEGIN
  PERFORM set_config('zabhub.confirming', 'on', true);      -- allowed for this transaction only
  INSERT INTO group_members(group_id, user_id, member_role) VALUES (p_group_id, p_supervisor_id, 'supervisor');
  PERFORM set_config('zabhub.confirming', 'off', true);
  UPDATE groups SET status = 'confirmed' WHERE id = p_group_id;
  INSERT INTO group_projects(group_id, title, description, domain, source)
       VALUES (p_group_id, p_title, p_description, p_domain, 'supervisor_accepted')
  ON CONFLICT (group_id) DO UPDATE
       SET title = EXCLUDED.title, description = EXCLUDED.description, domain = EXCLUDED.domain;
  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
       SELECT user_id, 'supervisor_confirmed', 'Supervisor confirmed',
              'A supervisor accepted your group.', '/my-group', 'group', p_group_id
         FROM group_members WHERE group_id = p_group_id AND member_role = 'student';
END $$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
-- 2.2 MERGING TWO GROUPS (4 students) - only with the coordinator's approval
-- ---------------------------------------------------------------------
CREATE TABLE group_merge_requests (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    group_a_id    BIGINT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,   -- this group stays (id and number are kept)
    group_b_id    BIGINT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,   -- this group joins group A
    requested_by  BIGINT NOT NULL REFERENCES users(id),
    reason        TEXT NOT NULL,                                             -- e.g. "panel allowed 2 groups for this project"
    status        VARCHAR(10) NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','approved','rejected','cancelled')),
    decided_by    BIGINT REFERENCES users(id),                               -- the coordinator
    decided_at    TIMESTAMPTZ,
    decision_note TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (group_a_id <> group_b_id),
    CHECK (status IN ('pending','cancelled') OR (decided_by IS NOT NULL AND decided_at IS NOT NULL))
);
CREATE UNIQUE INDEX uq_merge_pending_pair ON group_merge_requests
    (LEAST(group_a_id, group_b_id), GREATEST(group_a_id, group_b_id)) WHERE status = 'pending';
CREATE INDEX idx_merge_status ON group_merge_requests(status, created_at);
CREATE TRIGGER trg_merge_role BEFORE INSERT OR UPDATE ON group_merge_requests
    FOR EACH ROW EXECUTE FUNCTION require_role('decided_by','coordinator');

-- A student asks to merge his group (group A) with another group (group B).
-- The coordinators of his campus and the students of group B are told.
CREATE FUNCTION request_group_merge(p_user BIGINT, p_other_group BIGINT, p_reason TEXT) RETURNS BIGINT AS $$
DECLARE my_group BIGINT; my_status TEXT; other_status TEXT; rid BIGINT; my_campus TEXT;
BEGIN
  SELECT gm.group_id, g.status, u.campus INTO my_group, my_status, my_campus
    FROM group_members gm JOIN groups g ON g.id = gm.group_id JOIN users u ON u.id = gm.user_id
   WHERE gm.user_id = p_user AND gm.member_role = 'student';
  IF NOT FOUND THEN RAISE EXCEPTION 'Only a student who is in a group can ask for a merge'; END IF;
  IF my_group = p_other_group THEN RAISE EXCEPTION 'You cannot merge your group with itself'; END IF;
  SELECT status INTO other_status FROM groups WHERE id = p_other_group;
  IF NOT FOUND THEN RAISE EXCEPTION 'The other group does not exist'; END IF;
  IF my_status NOT IN ('open','confirmed') OR other_status NOT IN ('open','confirmed') THEN
    RAISE EXCEPTION 'Only open or confirmed groups can be merged (yours is %, the other is %)', my_status, other_status;
  END IF;
  IF coalesce(trim(p_reason), '') = '' THEN RAISE EXCEPTION 'Please write the reason for the merge'; END IF;

  INSERT INTO group_merge_requests(group_a_id, group_b_id, requested_by, reason)
       VALUES (my_group, p_other_group, p_user, p_reason) RETURNING id INTO rid;

  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    SELECT id, 'group_merge_requested', 'Group merge request',
           'A group asked to merge with another group. Please review it.', '/merge-requests', 'group_merge_request', rid
      FROM users WHERE role = 'coordinator' AND campus = my_campus;
  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    SELECT user_id, 'group_merge_requested', 'Merge request for your group',
           'Another group asked to merge with yours. The coordinator will decide.', '/my-group', 'group_merge_request', rid
      FROM group_members WHERE group_id = p_other_group AND member_role = 'student';
  RETURN rid;
END $$ LANGUAGE plpgsql;

-- The student who asked can withdraw a pending request.
CREATE FUNCTION cancel_group_merge(p_request_id BIGINT, p_user BIGINT) RETURNS VOID AS $$
BEGIN
  UPDATE group_merge_requests SET status = 'cancelled'
   WHERE id = p_request_id AND requested_by = p_user AND status = 'pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'No pending request of yours with this id'; END IF;
END $$ LANGUAGE plpgsql;

-- The coordinator approves: students of group B move into group A (max 4 in total).
-- Group B is kept as history with status 'merged'.
CREATE FUNCTION approve_group_merge(p_request_id BIGINT, p_coordinator BIGINT, p_note TEXT DEFAULT NULL)
RETURNS BIGINT AS $$
DECLARE r group_merge_requests%ROWTYPE; ga groups%ROWTYPE; gb groups%ROWTYPE;
        na INT; nb INT; sup_a BIGINT; sup_b BIGINT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_coordinator AND role = 'coordinator') THEN
    RAISE EXCEPTION 'Only the coordinator can approve a merge';
  END IF;
  SELECT * INTO r FROM group_merge_requests WHERE id = p_request_id AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Merge request not found or already decided'; END IF;

  PERFORM 1 FROM groups WHERE id IN (r.group_a_id, r.group_b_id) ORDER BY id FOR UPDATE;   -- same order: no deadlock
  SELECT * INTO ga FROM groups WHERE id = r.group_a_id;
  SELECT * INTO gb FROM groups WHERE id = r.group_b_id;
  IF ga.status NOT IN ('open','confirmed') OR gb.status NOT IN ('open','confirmed') THEN
    RAISE EXCEPTION 'Only open or confirmed groups can be merged (A is %, B is %)', ga.status, gb.status;
  END IF;

  SELECT count(*) INTO na FROM group_members WHERE group_id = ga.id AND member_role = 'student';
  SELECT count(*) INTO nb FROM group_members WHERE group_id = gb.id AND member_role = 'student';
  IF na + nb > 4 THEN RAISE EXCEPTION 'A merged group can have at most 4 students (% + %)', na, nb; END IF;

  SELECT user_id INTO sup_a FROM group_members WHERE group_id = ga.id AND member_role = 'supervisor';
  SELECT user_id INTO sup_b FROM group_members WHERE group_id = gb.id AND member_role = 'supervisor';
  IF sup_a IS NOT NULL AND sup_b IS NOT NULL AND sup_a <> sup_b THEN
    RAISE EXCEPTION 'The two groups have different supervisors. Decide on one supervisor first';
  END IF;

  IF EXISTS (SELECT 1 FROM weekly_tasks  WHERE group_id IN (ga.id, gb.id))
  OR EXISTS (SELECT 1 FROM targets       WHERE group_id IN (ga.id, gb.id))
  OR EXISTS (SELECT 1 FROM project_plans WHERE group_id IN (ga.id, gb.id))
  OR EXISTS (SELECT 1 FROM weekly_logs   WHERE group_id IN (ga.id, gb.id)) THEN
    RAISE EXCEPTION 'Groups that already have weekly tasks, targets, plans or logs cannot be merged';
  END IF;

  -- students (and the supervisor, if only group B has one) move to group A
  UPDATE group_members SET group_id = ga.id WHERE group_id = gb.id AND member_role = 'student';
  IF sup_b IS NOT NULL THEN
    IF sup_a IS NULL THEN
      UPDATE group_members SET group_id = ga.id WHERE group_id = gb.id AND member_role = 'supervisor';
    ELSE
      DELETE FROM group_members WHERE group_id = gb.id AND member_role = 'supervisor';
    END IF;
  END IF;
  -- the project of A is kept; if A has none, it takes the project of B
  UPDATE group_projects SET group_id = ga.id
   WHERE group_id = gb.id AND NOT EXISTS (SELECT 1 FROM group_projects WHERE group_id = ga.id);
  -- documents of B move to A (a required document that A already submitted stays with B)
  UPDATE documents SET group_id = ga.id WHERE group_id = gb.id;
  UPDATE document_submissions s SET group_id = ga.id
   WHERE s.group_id = gb.id
     AND NOT EXISTS (SELECT 1 FROM document_submissions x WHERE x.req_id = s.req_id AND x.group_id = ga.id);

  IF sup_a IS NULL AND sup_b IS NOT NULL THEN
    UPDATE groups SET status = 'confirmed' WHERE id = ga.id;
  END IF;
  UPDATE groups SET status = 'merged', merged_into = ga.id WHERE id = gb.id;

  -- any other pending merge request of these two groups is closed
  UPDATE group_merge_requests SET status = 'cancelled'
   WHERE status = 'pending' AND id <> r.id
     AND (group_a_id IN (ga.id, gb.id) OR group_b_id IN (ga.id, gb.id));
  UPDATE group_merge_requests
     SET status = 'approved', decided_by = p_coordinator, decided_at = now(), decision_note = p_note
   WHERE id = r.id;

  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    SELECT user_id, 'group_merge_approved', 'Groups merged',
           'The coordinator approved the merge. Your group now has ' || (na + nb) || ' students.',
           '/my-group', 'group', ga.id
      FROM group_members WHERE group_id = ga.id;
  RETURN ga.id;
END $$ LANGUAGE plpgsql;

CREATE FUNCTION reject_group_merge(p_request_id BIGINT, p_coordinator BIGINT, p_note TEXT DEFAULT NULL)
RETURNS VOID AS $$
DECLARE r group_merge_requests%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_coordinator AND role = 'coordinator') THEN
    RAISE EXCEPTION 'Only the coordinator can reject a merge';
  END IF;
  UPDATE group_merge_requests
     SET status = 'rejected', decided_by = p_coordinator, decided_at = now(), decision_note = p_note
   WHERE id = p_request_id AND status = 'pending' RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'Merge request not found or already decided'; END IF;
  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    SELECT user_id, 'group_merge_rejected', 'Merge request rejected',
           'The coordinator did not approve the merge.', '/my-group', 'group_merge_request', r.id
      FROM group_members WHERE group_id IN (r.group_a_id, r.group_b_id) AND member_role = 'student';
END $$ LANGUAGE plpgsql;

-- =====================================================================
-- 3. PROJECT ARCHIVE + CURRENT PROJECTS (coordinator imports, students read)
-- =====================================================================
CREATE TABLE archive_imports (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind         VARCHAR(10) NOT NULL DEFAULT 'archive' CHECK (kind IN ('archive','current')),
    imported_by  BIGINT NOT NULL REFERENCES users(id),
    file_name    VARCHAR(200) NOT NULL,
    rows_total   INT NOT NULL DEFAULT 0,
    rows_ok      INT NOT NULL DEFAULT 0,
    rows_failed  INT NOT NULL DEFAULT 0,
    error_report JSONB,
    imported_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_ai_role BEFORE INSERT ON archive_imports FOR EACH ROW EXECUTE FUNCTION require_role('imported_by','coordinator');

-- Earlier years (imported once). Later, finished projects arrive automatically (see 3.1).
CREATE TABLE archive_projects (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source_group_id  BIGINT UNIQUE REFERENCES groups(id) ON DELETE SET NULL,   -- set when archived automatically
    import_id        BIGINT REFERENCES archive_imports(id) ON DELETE SET NULL,
    name             VARCHAR(200) NOT NULL,
    description      TEXT NOT NULL,
    domain           VARCHAR(80),
    batch            VARCHAR(20),
    supervisor_name  VARCHAR(120),
    members          TEXT[] NOT NULL DEFAULT '{}',
    keywords         TEXT[] NOT NULL DEFAULT '{}',
    report_path      VARCHAR(500),                 -- final report (soft copy); the file stays in storage
    report_file_name VARCHAR(255),
    report_size      BIGINT CHECK (report_size >= 0),
    is_published     BOOLEAN NOT NULL DEFAULT TRUE, -- auto-archived start as FALSE until the coordinator checks them
    embedding        vector(384),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_archive_domain_batch ON archive_projects(domain, batch);

-- Current-batch projects: ideas accepted by supervisors (group_id set, filled
-- by confirm_group_supervisor) or a list imported by the coordinator (group_id NULL).
CREATE TABLE group_projects (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    group_id     BIGINT UNIQUE REFERENCES groups(id) ON DELETE CASCADE,
    import_id    BIGINT REFERENCES archive_imports(id) ON DELETE SET NULL,
    title        VARCHAR(200) NOT NULL,
    description  TEXT NOT NULL,
    domain       VARCHAR(80),
    batch        VARCHAR(20),
    source       VARCHAR(20) NOT NULL DEFAULT 'supervisor_accepted'
                 CHECK (source IN ('supervisor_accepted','imported')),
    embedding    vector(384),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (source = 'imported' OR group_id IS NOT NULL)
);

-- =====================================================================
-- 4. IDEA OVERLAP CHECKER (FYP-II)  - advice only
-- =====================================================================
CREATE TABLE idea_checks (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    group_id      BIGINT REFERENCES groups(id) ON DELETE CASCADE,
    submitted_by  BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title         VARCHAR(200) NOT NULL,
    description   TEXT NOT NULL,
    embedding     vector(384),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_idea_checks_user ON idea_checks(submitted_by, created_at DESC);

CREATE TABLE idea_check_results (          -- match_rank 1 = top match, then the next ones
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    check_id            BIGINT NOT NULL REFERENCES idea_checks(id) ON DELETE CASCADE,
    match_rank          SMALLINT NOT NULL CHECK (match_rank >= 1),
    source              VARCHAR(15) NOT NULL CHECK (source IN ('archive','current')),
    archive_project_id  BIGINT REFERENCES archive_projects(id) ON DELETE CASCADE,
    matched_project_id  BIGINT REFERENCES group_projects(id)   ON DELETE CASCADE,
    similarity_score    NUMERIC(5,4) NOT NULL CHECK (similarity_score BETWEEN 0 AND 1),
    matched_passage     TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (check_id, match_rank),
    CHECK (
        (source = 'archive' AND archive_project_id IS NOT NULL AND matched_project_id IS NULL) OR
        (source = 'current' AND matched_project_id IS NOT NULL AND archive_project_id IS NULL))
);
CREATE INDEX idx_overlap_check ON idea_check_results(check_id, similarity_score DESC);

-- =====================================================================
-- 5. AI PLANNER: WBS + GANTT (FYP-II)
-- =====================================================================
CREATE TABLE project_plans (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    group_id       BIGINT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    title          VARCHAR(200) NOT NULL,
    version        INT NOT NULL DEFAULT 1,
    status         VARCHAR(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
    source         VARCHAR(10) NOT NULL DEFAULT 'manual' CHECK (source IN ('ai','manual')),
    model_name     VARCHAR(80),
    start_date     DATE,
    end_date       DATE,
    created_by     BIGINT NOT NULL REFERENCES users(id),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (group_id, version),
    CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);
CREATE TRIGGER trg_plans_upd BEFORE UPDATE ON project_plans FOR EACH ROW EXECUTE FUNCTION set_updated_at();
-- a group has only one ACTIVE plan
CREATE UNIQUE INDEX ux_one_active_plan ON project_plans(group_id) WHERE status = 'active';

-- WBS tree: parent_id NULL = a phase, children are tasks / sub-tasks
CREATE TABLE plan_tasks (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    plan_id           BIGINT NOT NULL REFERENCES project_plans(id) ON DELETE CASCADE,
    parent_id         BIGINT REFERENCES plan_tasks(id) ON DELETE CASCADE,
    wbs_code          VARCHAR(20) NOT NULL,
    title             VARCHAR(200) NOT NULL,
    description       TEXT,
    done_when         TEXT,
    start_date        DATE,
    end_date          DATE,
    duration_days     INT CHECK (duration_days >= 0),
    progress_percent  INT NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
    status            VARCHAR(15) NOT NULL DEFAULT 'not_started'
                      CHECK (status IN ('not_started','in_progress','done','delayed')),
    owner_user_id     BIGINT REFERENCES users(id) ON DELETE SET NULL,
    position          INT NOT NULL DEFAULT 0,
    UNIQUE (plan_id, wbs_code),
    CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);
CREATE INDEX idx_plan_tasks_plan ON plan_tasks(plan_id, position);

CREATE TABLE plan_task_dependencies (
    task_id            BIGINT NOT NULL REFERENCES plan_tasks(id) ON DELETE CASCADE,
    depends_on_task_id BIGINT NOT NULL REFERENCES plan_tasks(id) ON DELETE CASCADE,
    PRIMARY KEY (task_id, depends_on_task_id),
    CHECK (task_id <> depends_on_task_id)
);

-- =====================================================================
-- 6. WEEKLY TASKS (supervisor gives to the group, members split the work)
-- =====================================================================
CREATE TABLE weekly_tasks (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    group_id      BIGINT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    supervisor_id BIGINT NOT NULL REFERENCES users(id),
    week_start    DATE   NOT NULL,
    title         VARCHAR(200) NOT NULL,
    description   TEXT,
    due_date      DATE,
    status        VARCHAR(15) NOT NULL DEFAULT 'assigned'
                  CHECK (status IN ('assigned','in_progress','completed','overdue')),
    completed_by  BIGINT REFERENCES users(id),     -- the supervisor who marked it done
    completed_at  TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (status <> 'completed' OR (completed_by IS NOT NULL AND completed_at IS NOT NULL))
);
CREATE INDEX idx_weekly_tasks_group ON weekly_tasks(group_id, week_start);

-- only the group's own supervisor can give it a weekly task
CREATE FUNCTION check_weekly_task_supervisor() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM group_members
                  WHERE group_id = NEW.group_id AND user_id = NEW.supervisor_id AND member_role = 'supervisor') THEN
    RAISE EXCEPTION 'User % is not the supervisor of group %', NEW.supervisor_id, NEW.group_id;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_weekly_task_sup BEFORE INSERT ON weekly_tasks FOR EACH ROW EXECUTE FUNCTION check_weekly_task_supervisor();

-- only the group's supervisor can mark a task done; re-opening a task clears the "done" fields
CREATE FUNCTION weekly_task_completion() RETURNS trigger AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    IF NEW.completed_by IS NULL OR NOT EXISTS (SELECT 1 FROM group_members
         WHERE group_id = NEW.group_id AND user_id = NEW.completed_by AND member_role = 'supervisor') THEN
      RAISE EXCEPTION 'Only the supervisor of this group can mark a weekly task as done';
    END IF;
    NEW.completed_at := coalesce(NEW.completed_at, now());
  ELSIF NEW.status <> 'completed' THEN
    NEW.completed_by := NULL;
    NEW.completed_at := NULL;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_weekly_task_done BEFORE UPDATE ON weekly_tasks FOR EACH ROW EXECUTE FUNCTION weekly_task_completion();

-- Group decides who does what
CREATE TABLE task_assignments (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    weekly_task_id   BIGINT NOT NULL REFERENCES weekly_tasks(id) ON DELETE CASCADE,
    assigned_to      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assigned_by      BIGINT NOT NULL REFERENCES users(id),
    part_description TEXT NOT NULL,
    status           VARCHAR(15) NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','done')),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at     TIMESTAMPTZ
);
CREATE INDEX idx_assign_user ON task_assignments(assigned_to, status);

-- the work can only be given to STUDENT members of the task's group
CREATE FUNCTION check_assignment_member() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM weekly_tasks wt JOIN group_members gm ON gm.group_id = wt.group_id
                  WHERE wt.id = NEW.weekly_task_id AND gm.user_id = NEW.assigned_to AND gm.member_role = 'student') THEN
    RAISE EXCEPTION 'Task can only be assigned to a student of the same group';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_assign_member BEFORE INSERT ON task_assignments FOR EACH ROW EXECUTE FUNCTION check_assignment_member();

CREATE TABLE task_comments (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    weekly_task_id  BIGINT NOT NULL REFERENCES weekly_tasks(id) ON DELETE CASCADE,
    assignment_id   BIGINT REFERENCES task_assignments(id) ON DELETE CASCADE,
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    comment         TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_task_comments ON task_comments(weekly_task_id, created_at);

-- =====================================================================
-- 7. TARGETS + EVIDENCE (a PDF/DOC file or a link; no photos or videos)
-- =====================================================================
CREATE TABLE targets (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    group_id           BIGINT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    plan_task_id       BIGINT REFERENCES plan_tasks(id) ON DELETE SET NULL,
    weekly_task_id     BIGINT REFERENCES weekly_tasks(id) ON DELETE SET NULL,
    title              VARCHAR(200) NOT NULL,
    description        TEXT,
    done_when          TEXT,
    due_date           DATE,
    source             VARCHAR(15) NOT NULL DEFAULT 'manual'
                       CHECK (source IN ('manual','planner','weekly_task','feedback','meeting')),
    assigned_to        BIGINT REFERENCES users(id) ON DELETE SET NULL,
    status             VARCHAR(25) NOT NULL DEFAULT 'open'
                       CHECK (status IN ('open','in_progress','submitted','needs_more_evidence','achieved','rejected')),
    created_by         BIGINT NOT NULL REFERENCES users(id),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    verified_by        BIGINT REFERENCES users(id),     -- supervisor (Projex side)
    verified_at        TIMESTAMPTZ,
    supervisor_remarks TEXT,
    -- 'achieved' only after the supervisor verified it
    CONSTRAINT chk_achieved_verified CHECK (status <> 'achieved' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL))
);
CREATE INDEX idx_targets_group_status ON targets(group_id, status);
CREATE INDEX idx_targets_weekly ON targets(weekly_task_id);

CREATE TABLE evidence_submissions (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    target_id      BIGINT NOT NULL REFERENCES targets(id) ON DELETE CASCADE,
    submitted_by   BIGINT NOT NULL REFERENCES users(id),
    note           TEXT,
    submitted_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    review_status  VARCHAR(15) NOT NULL DEFAULT 'pending'
                   CHECK (review_status IN ('pending','verified','needs_more','rejected')),
    reviewed_by    BIGINT REFERENCES users(id),
    reviewed_at    TIMESTAMPTZ,
    review_comment TEXT
);
CREATE INDEX idx_evidence_target ON evidence_submissions(target_id, submitted_at DESC);

CREATE TABLE evidence_files (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    submission_id  BIGINT NOT NULL REFERENCES evidence_submissions(id) ON DELETE CASCADE,
    file_name      VARCHAR(255) NOT NULL,
    file_path      VARCHAR(500) NOT NULL,       -- path in storage (or the URL for type 'link')
    file_type      VARCHAR(10) NOT NULL CHECK (file_type IN ('pdf','doc','link')),   -- no photos or videos
    mime_type      VARCHAR(100),
    file_size      BIGINT CHECK (file_size >= 0),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_evidence_files_sub ON evidence_files(submission_id);

-- =====================================================================
-- 8. WEEKLY LOG (auto-generated; supervisor confirms, then it is LOCKED)
-- =====================================================================
CREATE TABLE weekly_logs (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    group_id         BIGINT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    week_number      SMALLINT NOT NULL CHECK (week_number BETWEEN 1 AND 16),
    week_start       DATE NOT NULL,
    week_end         DATE NOT NULL,
    work_done        TEXT,
    next_steps       TEXT,
    auto_generated   BOOLEAN NOT NULL DEFAULT TRUE,
    status           VARCHAR(15) NOT NULL DEFAULT 'draft'
                     CHECK (status IN ('draft','submitted','confirmed','returned')),
    generated_at     TIMESTAMPTZ,
    submitted_by     BIGINT REFERENCES users(id),
    submitted_at     TIMESTAMPTZ,
    confirmed_by     BIGINT REFERENCES users(id),     -- the group's supervisor (Projex side)
    confirmed_at     TIMESTAMPTZ,
    supervisor_remarks TEXT,
    pdf_path         VARCHAR(500),
    UNIQUE (group_id, week_start),
    UNIQUE (group_id, week_number),
    CHECK (week_end >= week_start),
    CHECK (status <> 'confirmed' OR (confirmed_by IS NOT NULL AND confirmed_at IS NOT NULL))
);

-- what each member did that week
CREATE TABLE weekly_log_items (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    log_id          BIGINT NOT NULL REFERENCES weekly_logs(id) ON DELETE CASCADE,
    -- task   = one line per weekly task, with its date (built by itself)
    -- member = what one student did under that task (built by itself)
    -- manual = a line a student added by hand (never touched by the rebuild)
    source          VARCHAR(10) NOT NULL DEFAULT 'manual' CHECK (source IN ('task','member','manual')),
    parent_id       BIGINT REFERENCES weekly_log_items(id) ON DELETE CASCADE,   -- member line -> its task line
    weekly_task_id  BIGINT REFERENCES weekly_tasks(id) ON DELETE SET NULL,
    assignment_id   BIGINT REFERENCES task_assignments(id) ON DELETE SET NULL,
    user_id         BIGINT REFERENCES users(id),                -- NULL on a task line (it belongs to the whole group)
    item_date       DATE,                                       -- day the supervisor marked it done, else the due date
    work_done       TEXT NOT NULL,                              -- the one-line description
    note            TEXT,                                       -- the member's comments on the task
    status          VARCHAR(15) NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','done','blocked')),
    CHECK (source = 'task' OR user_id IS NOT NULL)
);
CREATE INDEX idx_log_items_log ON weekly_log_items(log_id);

-- photos / videos attached to the log
CREATE TABLE log_evidence (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    log_id       BIGINT NOT NULL REFERENCES weekly_logs(id) ON DELETE CASCADE,
    file_name    VARCHAR(200) NOT NULL,
    file_type    VARCHAR(5) NOT NULL CHECK (file_type IN ('image','video')),
    file_path    VARCHAR(500) NOT NULL,
    file_size    BIGINT CHECK (file_size >= 0),
    uploaded_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_log_evidence_log ON log_evidence(log_id);

-- A confirmed log can never be edited or deleted. Only a SUBMITTED log can be
-- confirmed, and only by the supervisor of that group.
CREATE FUNCTION lock_confirmed_log() RETURNS trigger AS $$
BEGIN
  IF OLD.status = 'confirmed' THEN
    RAISE EXCEPTION 'Weekly log % is confirmed and locked', OLD.id;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF NEW.status = 'confirmed' THEN
    IF OLD.status <> 'submitted' THEN RAISE EXCEPTION 'Only a submitted log can be confirmed'; END IF;
    IF NOT EXISTS (SELECT 1 FROM group_members
                    WHERE group_id = NEW.group_id AND user_id = NEW.confirmed_by AND member_role = 'supervisor') THEN
      RAISE EXCEPTION 'Only the supervisor of this group can confirm the log';
    END IF;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_lock_log BEFORE UPDATE OR DELETE ON weekly_logs FOR EACH ROW EXECUTE FUNCTION lock_confirmed_log();

-- items and files of a confirmed log are locked too (no-op when the log itself is being deleted)
CREATE FUNCTION lock_log_children() RETURNS trigger AS $$
DECLARE lid BIGINT; st VARCHAR;
BEGIN
  lid := CASE WHEN TG_OP = 'DELETE' THEN OLD.log_id ELSE NEW.log_id END;
  SELECT status INTO st FROM weekly_logs WHERE id = lid;
  IF st = 'confirmed' THEN RAISE EXCEPTION 'Items and evidence of a confirmed log cannot be changed'; END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_lock_items    BEFORE INSERT OR UPDATE OR DELETE ON weekly_log_items FOR EACH ROW EXECUTE FUNCTION lock_log_children();
CREATE TRIGGER trg_lock_evidence BEFORE INSERT OR UPDATE OR DELETE ON log_evidence     FOR EACH ROW EXECUTE FUNCTION lock_log_children();

-- Builds (or refreshes) the log of one week from the weekly tasks:
--   * one line per weekly task, with a date -> "work done" (done by the supervisor)
--     or "next steps" (still open)
--   * under each task, one line per student with his part and his comments
-- Lines written by hand (source = 'manual') are never touched. If a student edits
-- the two texts by hand, the backend sets auto_generated = FALSE and they are kept too.
-- A confirmed log is locked and never rebuilt. Returns the log id.
CREATE FUNCTION generate_weekly_log(p_group_id BIGINT, p_week_start DATE) RETURNS BIGINT AS $$
DECLARE lid BIGINT; st TEXT; base DATE; wk INT; created BOOLEAN := FALSE;
        done_txt TEXT; next_txt TEXT; has_tasks BOOLEAN;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM groups WHERE id = p_group_id AND status = 'confirmed') THEN
    RAISE EXCEPTION 'Weekly logs start after a supervisor has confirmed the group';
  END IF;
  SELECT min(week_start) INTO base FROM weekly_tasks WHERE group_id = p_group_id;
  wk := greatest(1, (p_week_start - coalesce(base, p_week_start)) / 7 + 1);

  SELECT id, status INTO lid, st FROM weekly_logs WHERE group_id = p_group_id AND week_start = p_week_start FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO weekly_logs(group_id, week_number, week_start, week_end, generated_at)
         VALUES (p_group_id, wk, p_week_start, p_week_start + 6, now()) RETURNING id INTO lid;
    created := TRUE;
  ELSIF st = 'confirmed' THEN
    RAISE EXCEPTION 'The log of this week is confirmed and locked';
  END IF;

  DELETE FROM weekly_log_items WHERE log_id = lid AND source IN ('task','member');

  INSERT INTO weekly_log_items(log_id, source, weekly_task_id, item_date, work_done, status)
  SELECT lid, 'task', wt.id, coalesce(wt.completed_at::date, wt.due_date, wt.week_start), wt.title,
         CASE WHEN wt.status = 'completed' THEN 'done' ELSE 'in_progress' END
    FROM weekly_tasks wt
   WHERE wt.group_id = p_group_id AND wt.week_start = p_week_start
   ORDER BY wt.id;

  INSERT INTO weekly_log_items(log_id, source, parent_id, weekly_task_id, assignment_id, user_id,
                               item_date, work_done, note, status)
  SELECT lid, 'member', t.id, a.weekly_task_id, a.id, a.assigned_to, a.completed_at::date, a.part_description,
         (SELECT string_agg(c.comment, '; ' ORDER BY c.created_at) FROM task_comments c
           WHERE c.weekly_task_id = a.weekly_task_id AND c.user_id = a.assigned_to),
         CASE WHEN a.status = 'done' THEN 'done' ELSE 'in_progress' END
    FROM task_assignments a
    JOIN weekly_log_items t ON t.log_id = lid AND t.source = 'task' AND t.weekly_task_id = a.weekly_task_id
   ORDER BY a.id;

  SELECT EXISTS (SELECT 1 FROM weekly_log_items WHERE log_id = lid AND source = 'task') INTO has_tasks;
  SELECT string_agg('- ' || to_char(item_date, 'DD Mon YYYY') || ': ' || work_done, E'\n' ORDER BY item_date, id)
    INTO done_txt FROM weekly_log_items WHERE log_id = lid AND source = 'task' AND status = 'done';
  SELECT string_agg('- ' || work_done || ' (due ' || to_char(item_date, 'DD Mon YYYY') || ')', E'\n' ORDER BY item_date, id)
    INTO next_txt FROM weekly_log_items WHERE log_id = lid AND source = 'task' AND status <> 'done';
  UPDATE weekly_logs
     SET work_done  = coalesce(done_txt, CASE WHEN has_tasks THEN 'No task was marked done this week.'
                                              ELSE 'No weekly task was given this week.' END),
         next_steps = coalesce(next_txt, 'Nothing is pending.'),
         generated_at = now()
   WHERE id = lid AND auto_generated;

  IF created THEN
    INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
      SELECT user_id, 'log_ready', 'Weekly log ready', 'Your weekly log was created from this week''s task. Check it.',
             '/weekly-log', 'weekly_log', lid
        FROM group_members WHERE group_id = p_group_id AND member_role = 'student';
  END IF;
  RETURN lid;
END $$ LANGUAGE plpgsql;

-- Used by the triggers below. It never raises an error, so giving a task, assigning a part
-- or writing a comment can never fail because of the log.
CREATE FUNCTION refresh_weekly_log(p_group_id BIGINT, p_week_start DATE) RETURNS VOID AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM groups WHERE id = p_group_id AND status = 'confirmed')
     AND NOT EXISTS (SELECT 1 FROM weekly_logs WHERE group_id = p_group_id AND week_start = p_week_start AND status = 'confirmed') THEN
    PERFORM generate_weekly_log(p_group_id, p_week_start);
  END IF;
EXCEPTION WHEN check_violation THEN
  RAISE WARNING 'Weekly log not built for group % week %: %', p_group_id, p_week_start, SQLERRM;
END $$ LANGUAGE plpgsql;

-- Run once a week (for example from a scheduled job): makes sure every confirmed group has the
-- log of that week, also in a week without a task. A confirmed (locked) log is skipped.
-- Returns how many logs were built or refreshed.
CREATE FUNCTION generate_weekly_logs_for_week(p_week_start DATE) RETURNS INT AS $$
DECLARE g RECORD; n INT := 0;
BEGIN
  FOR g IN SELECT id FROM groups WHERE status = 'confirmed' LOOP
    IF NOT EXISTS (SELECT 1 FROM weekly_logs WHERE group_id = g.id AND week_start = p_week_start AND status = 'confirmed') THEN
      PERFORM generate_weekly_log(g.id, p_week_start);
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END $$ LANGUAGE plpgsql;

-- The log follows the work by itself (nothing to click):
CREATE FUNCTION trg_log_from_task() RETURNS trigger AS $$
BEGIN
  PERFORM refresh_weekly_log(NEW.group_id, NEW.week_start);
  IF TG_OP = 'UPDATE' AND OLD.week_start <> NEW.week_start THEN
    PERFORM refresh_weekly_log(OLD.group_id, OLD.week_start);
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_weekly_task_log AFTER INSERT OR UPDATE ON weekly_tasks
    FOR EACH ROW EXECUTE FUNCTION trg_log_from_task();

CREATE FUNCTION trg_log_from_assignment() RETURNS trigger AS $$
DECLARE tid BIGINT; g BIGINT; w DATE;
BEGIN
  tid := CASE WHEN TG_OP = 'DELETE' THEN OLD.weekly_task_id ELSE NEW.weekly_task_id END;
  SELECT group_id, week_start INTO g, w FROM weekly_tasks WHERE id = tid;
  IF FOUND THEN PERFORM refresh_weekly_log(g, w); END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_assignment_log AFTER INSERT OR UPDATE OR DELETE ON task_assignments
    FOR EACH ROW EXECUTE FUNCTION trg_log_from_assignment();

CREATE FUNCTION trg_log_from_comment() RETURNS trigger AS $$
DECLARE g BIGINT; w DATE;
BEGIN
  SELECT group_id, week_start INTO g, w FROM weekly_tasks WHERE id = NEW.weekly_task_id;
  IF FOUND THEN PERFORM refresh_weekly_log(g, w); END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_comment_log AFTER INSERT ON task_comments
    FOR EACH ROW EXECUTE FUNCTION trg_log_from_comment();

-- =====================================================================
-- 9. COORDINATOR <-> STUDENT
--    audience_batch / audience_campus NULL = visible to everyone
-- =====================================================================
CREATE TABLE announcements (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    coordinator_id  BIGINT NOT NULL REFERENCES users(id),
    title           VARCHAR(200) NOT NULL,
    body            TEXT NOT NULL,
    audience        VARCHAR(15) NOT NULL DEFAULT 'all' CHECK (audience IN ('all','students','supervisors')),
    audience_batch  VARCHAR(20),
    audience_campus VARCHAR(50) REFERENCES campuses(name),
    is_pinned       BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at      TIMESTAMPTZ
);
CREATE INDEX idx_ann_created ON announcements(created_at DESC);
CREATE TRIGGER trg_an_role BEFORE INSERT ON announcements FOR EACH ROW EXECUTE FUNCTION require_role('coordinator_id','coordinator');

-- Files (only the path is stored, the file is in file storage).
--   coordinator, group_id NULL      -> templates / guidelines for everyone
--   student, group_id set           -> the group's file (supervisor and coordinator can see it)
--   supervisor, group_id set        -> feedback / files for that group
--   recipient_id set                -> private between uploader and that person
--   category final_report / booklet -> picked up by the automatic archive
CREATE TABLE documents (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uploaded_by     BIGINT NOT NULL REFERENCES users(id),
    group_id        BIGINT REFERENCES groups(id) ON DELETE CASCADE,
    recipient_id    BIGINT REFERENCES users(id) ON DELETE SET NULL,
    title           VARCHAR(200) NOT NULL,
    description     TEXT,
    category        VARCHAR(15) NOT NULL DEFAULT 'other'
                    CHECK (category IN ('template','guideline','form','proposal','srs','erd','sds','bmc','schedule',
                                        'report','final_report','booklet','feedback','other')),
    file_name       VARCHAR(255) NOT NULL,
    file_path       VARCHAR(500) NOT NULL,
    file_size       BIGINT CHECK (file_size >= 0),
    audience_batch  VARCHAR(20),
    audience_campus VARCHAR(50) REFERENCES campuses(name),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_documents_group ON documents(group_id);

-- templates, guidelines and forms can only come from the coordinator
CREATE FUNCTION check_document_uploader() RETURNS trigger AS $$
BEGIN
  IF NEW.category IN ('template','guideline','form','schedule')
     AND NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.uploaded_by AND role = 'coordinator') THEN
    RAISE EXCEPTION 'Only the coordinator can upload a %', NEW.category;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_doc_uploader BEFORE INSERT ON documents FOR EACH ROW EXECUTE FUNCTION check_document_uploader();

-- What students must submit and by when (Proposal, SRS, SDS, BMC, Test cases ...)
CREATE TABLE required_documents (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title           VARCHAR(120) NOT NULL,
    due_at          TIMESTAMPTZ,
    audience_batch  VARCHAR(20),
    audience_campus VARCHAR(50) REFERENCES campuses(name),
    created_by      BIGINT NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_rd_role BEFORE INSERT ON required_documents FOR EACH ROW EXECUTE FUNCTION require_role('created_by','coordinator');

-- Uploads by student groups against a required document (every upload = a new version)
CREATE TABLE document_submissions (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    req_id        BIGINT NOT NULL REFERENCES required_documents(id) ON DELETE CASCADE,
    group_id      BIGINT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    uploaded_by   BIGINT NOT NULL REFERENCES users(id),
    version       INT NOT NULL DEFAULT 1,
    file_name     VARCHAR(255) NOT NULL,
    file_path     VARCHAR(500) NOT NULL,
    file_size     BIGINT CHECK (file_size >= 0),
    uploaded_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (req_id, group_id, version)
);
CREATE INDEX idx_subs_group ON document_submissions(group_id);

-- "Upcoming deadlines" card
CREATE TABLE deadlines (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title           VARCHAR(150) NOT NULL,
    due_at          TIMESTAMPTZ NOT NULL,
    audience_batch  VARCHAR(20),
    audience_campus VARCHAR(50) REFERENCES campuses(name),
    created_by      BIGINT NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_dl_role BEFORE INSERT ON deadlines FOR EACH ROW EXECUTE FUNCTION require_role('created_by','coordinator');

-- Student questions to the coordinator
CREATE TABLE coordinator_queries (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id  BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    group_id    BIGINT REFERENCES groups(id) ON DELETE SET NULL,
    subject     VARCHAR(200) NOT NULL,
    message     TEXT NOT NULL,
    status      VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','closed')),
    reply       TEXT,
    replied_by  BIGINT REFERENCES users(id),
    replied_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_queries_status ON coordinator_queries(status, created_at);
CREATE TRIGGER trg_cq_role BEFORE INSERT OR UPDATE ON coordinator_queries FOR EACH ROW EXECUTE FUNCTION require_role('replied_by','coordinator');

-- 9.1 Automatic archive: when a group is marked 'completed' (after the final
--     defence) its project is copied into archive_projects, unpublished, so
--     the coordinator checks it first. Only STUDENTS are listed as members.
CREATE FUNCTION archive_finished_project() RETURNS trigger AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    INSERT INTO archive_projects
        (source_group_id, name, description, domain, batch, supervisor_name, members,
         report_path, report_file_name, report_size, embedding, is_published)
    SELECT NEW.id, gp.title, gp.description, gp.domain,
           (SELECT min(u.batch) FROM group_members m JOIN users u ON u.id = m.user_id
             WHERE m.group_id = NEW.id AND m.member_role = 'student'),
           (SELECT u.full_name FROM group_members m JOIN users u ON u.id = m.user_id
             WHERE m.group_id = NEW.id AND m.member_role = 'supervisor'),
           COALESCE((SELECT array_agg(u.full_name ORDER BY u.full_name)
                       FROM group_members m JOIN users u ON u.id = m.user_id
                      WHERE m.group_id = NEW.id AND m.member_role = 'student'), '{}'),
           d.file_path, d.file_name, d.file_size, gp.embedding, FALSE
      FROM group_projects gp
      LEFT JOIN LATERAL (
            SELECT file_path, file_name, file_size FROM documents
             WHERE group_id = NEW.id AND category IN ('final_report','booklet')
             ORDER BY (category = 'final_report') DESC, created_at DESC LIMIT 1) d ON TRUE
     WHERE gp.group_id = NEW.id
    ON CONFLICT (source_group_id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_archive_on_complete AFTER UPDATE OF status ON groups
    FOR EACH ROW EXECUTE FUNCTION archive_finished_project();

-- =====================================================================
-- 10. VIEWS used by the student screens
-- =====================================================================
-- My Group page and dashboard: one row per member (students AND the supervisor)
CREATE VIEW v_group_members_detail AS
SELECT gm.group_id, g.group_code, g.status AS group_status, gm.user_id, u.zab_id, u.full_name, u.email,
       gm.member_role, u.batch, u.campus
FROM group_members gm
JOIN groups g ON g.id = gm.group_id
JOIN users  u ON u.id = gm.user_id;

-- Group card: group number, status, number of students and supervisor name.
-- group_code is NULL until Projex forms the panels; supervisor_name is NULL until a supervisor accepts.
CREATE VIEW v_group_overview AS
SELECT g.id AS group_id, g.group_code, g.name, g.status, g.merged_into,
       EXISTS (SELECT 1 FROM groups x WHERE x.merged_into = g.id) AS has_merged_group,
       (SELECT count(*) FROM group_members m WHERE m.group_id = g.id AND m.member_role = 'student') AS student_count,
       sup.id AS supervisor_id, sup.full_name AS supervisor_name
FROM groups g
LEFT JOIN group_members gs ON gs.group_id = g.id AND gs.member_role = 'supervisor'
LEFT JOIN users sup ON sup.id = gs.user_id;

-- Coordinator: the weekly log of every group. One row per member under each task line:
-- the task and its date, then who did which part, with his comments.
CREATE VIEW v_weekly_log_detail AS
SELECT l.id AS log_id, l.group_id, g.group_code, l.week_number, l.week_start, l.week_end, l.status AS log_status,
       t.item_date, t.work_done AS task_line, t.status AS task_status,
       m.user_id AS member_id, u.full_name AS member_name,
       m.work_done AS member_part, m.status AS member_status, m.note AS member_comments
FROM weekly_logs l
JOIN groups g ON g.id = l.group_id
JOIN weekly_log_items t ON t.log_id = l.id AND t.source = 'task'
LEFT JOIN weekly_log_items m ON m.parent_id = t.id AND m.source = 'member'
LEFT JOIN users u ON u.id = m.user_id;

-- Coordinator: merge requests with the group numbers
CREATE VIEW v_merge_requests AS
SELECT m.id, m.status, m.reason, m.created_at, m.decided_at,
       m.group_a_id, ga.group_code AS group_a_code, m.group_b_id, gb.group_code AS group_b_code,
       u.full_name AS requested_by_name
FROM group_merge_requests m
JOIN groups ga ON ga.id = m.group_a_id
JOIN groups gb ON gb.id = m.group_b_id
JOIN users  u  ON u.id  = m.requested_by;

-- Dashboard "Requests" card
CREATE VIEW v_request_counts AS
SELECT u.id AS user_id,
       (SELECT count(*) FROM partner_requests r WHERE r.to_user_id   = u.id AND r.status = 'pending') AS incoming,
       (SELECT count(*) FROM partner_requests r WHERE r.from_user_id = u.id AND r.status = 'pending') AS sent
FROM users u WHERE u.role = 'student';

-- Coordinator: latest upload per required document and group
CREATE VIEW v_latest_submissions AS
SELECT DISTINCT ON (req_id, group_id) *
FROM document_submissions ORDER BY req_id, group_id, version DESC;


-- =====================================================================
-- 10b. SUPERVISOR REQUESTS, PANELS, MEETINGS (Projex side)
-- =====================================================================
CREATE TABLE supervisor_requests (
    request_id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    group_id               BIGINT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    sent_by                BIGINT NOT NULL REFERENCES users(id),
    attempt_number         INT NOT NULL DEFAULT 1 CHECK (attempt_number IN (1,2)),   -- 1 = 48 h, 2 = 24 h
    idea_1_title           VARCHAR(255) NOT NULL,
    idea_1_description     TEXT NOT NULL,
    idea_2_title           VARCHAR(255),
    idea_2_description     TEXT,
    status                 VARCHAR(12) NOT NULL DEFAULT 'PENDING'
                           CHECK (status IN ('PENDING','ACCEPTED','REJECTED','OPEN_POOL','CANCELLED')),
    sent_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at             TIMESTAMPTZ,
    decided_at             TIMESTAMPTZ,
    accepted_supervisor_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    CHECK ((idea_2_title IS NULL) = (idea_2_description IS NULL))
);
CREATE UNIQUE INDEX ux_one_pending_request ON supervisor_requests(group_id) WHERE status = 'PENDING';
CREATE INDEX idx_sreq_group ON supervisor_requests(group_id, sent_at DESC);
CREATE TRIGGER trg_sreq_sender BEFORE INSERT ON supervisor_requests FOR EACH ROW EXECUTE FUNCTION require_role('sent_by','student');
CREATE TRIGGER trg_sreq_accepted BEFORE INSERT OR UPDATE ON supervisor_requests FOR EACH ROW EXECUTE FUNCTION require_role('accepted_supervisor_id','supervisor');

-- The 3 chosen supervisors. Only ONE of them holds the request at a time.
CREATE TABLE supervisor_request_preferences (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id       BIGINT NOT NULL REFERENCES supervisor_requests(request_id) ON DELETE CASCADE,
    supervisor_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    preference_order INT NOT NULL CHECK (preference_order BETWEEN 1 AND 3),
    status           VARCHAR(10) NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','holding','declined','accepted')),
    UNIQUE (request_id, preference_order),
    UNIQUE (request_id, supervisor_id)
);
CREATE UNIQUE INDEX ux_one_holder ON supervisor_request_preferences(request_id) WHERE status = 'holding';
CREATE INDEX idx_spref_sup ON supervisor_request_preferences(supervisor_id, status);
CREATE TRIGGER trg_spref_role BEFORE INSERT ON supervisor_request_preferences FOR EACH ROW EXECUTE FUNCTION require_role('supervisor_id','supervisor');

-- Group sends its request: status becomes 'request_pending'
CREATE FUNCTION send_supervisor_request(p_group BIGINT, p_student BIGINT,
        p_title1 VARCHAR, p_desc1 TEXT, p_title2 VARCHAR, p_desc2 TEXT, p_supervisors BIGINT[])
RETURNS BIGINT AS $$
DECLARE st TEXT; n INT; att INT; rid BIGINT; i INT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM group_members WHERE group_id = p_group AND user_id = p_student AND member_role = 'student') THEN
    RAISE EXCEPTION 'You are not a student of this group';
  END IF;
  SELECT status INTO st FROM groups WHERE id = p_group FOR UPDATE;
  IF st <> 'open' THEN
    RAISE EXCEPTION 'A supervisor request can be sent only while the group is open (status is %)', st;
  END IF;
  SELECT count(*) INTO n FROM group_members WHERE group_id = p_group AND member_role = 'student';
  IF n NOT IN (2,4) THEN RAISE EXCEPTION 'The group must have 2 or 4 students'; END IF;
  IF coalesce(array_length(p_supervisors,1),0) NOT BETWEEN 1 AND 3 THEN
    RAISE EXCEPTION 'Choose 1 to 3 supervisors';
  END IF;
  SELECT coalesce(max(attempt_number),0) + 1 INTO att
    FROM supervisor_requests WHERE group_id = p_group AND status <> 'CANCELLED';
  IF att > 2 THEN
    RAISE EXCEPTION 'Both attempts are used. The coordinator will place the group';
  END IF;

  INSERT INTO supervisor_requests(group_id, sent_by, attempt_number, idea_1_title, idea_1_description,
                                  idea_2_title, idea_2_description, expires_at)
  VALUES (p_group, p_student, att, p_title1, p_desc1, p_title2, p_desc2,
          now() + CASE WHEN att = 1 THEN interval '48 hours' ELSE interval '24 hours' END)
  RETURNING request_id INTO rid;

  FOR i IN 1..array_length(p_supervisors,1) LOOP
    INSERT INTO supervisor_request_preferences(request_id, supervisor_id, preference_order, status)
    VALUES (rid, p_supervisors[i], i, CASE WHEN i = 1 THEN 'holding' ELSE 'waiting' END);
  END LOOP;

  UPDATE groups SET status = 'request_pending' WHERE id = p_group;

  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    SELECT user_id, 'supervisor_update', 'Supervisor request sent',
           'Your request was sent to ' || (SELECT full_name FROM users WHERE id = p_supervisors[1]) || '.',
           '/supervisor', 'supervisor_request', rid
      FROM group_members WHERE group_id = p_group AND member_role = 'student';
  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    VALUES (p_supervisors[1], 'supervisor_request_received', 'New group request',
            'A group sent you its FYP idea: ' || left(p_title1, 150), '/requests', 'supervisor_request', rid);
  RETURN rid;
END $$ LANGUAGE plpgsql;

-- internal: the request ends without a supervisor -> group is open again
CREATE FUNCTION close_supervisor_request(p_request BIGINT) RETURNS VOID AS $$
DECLARE r supervisor_requests%ROWTYPE; final TEXT;
BEGIN
  SELECT * INTO r FROM supervisor_requests WHERE request_id = p_request AND status = 'PENDING' FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  final := CASE WHEN r.attempt_number >= 2 THEN 'OPEN_POOL' ELSE 'REJECTED' END;
  UPDATE supervisor_requests SET status = final, decided_at = now() WHERE request_id = p_request;
  UPDATE supervisor_request_preferences SET status = 'declined' WHERE request_id = p_request AND status IN ('holding','waiting');
  UPDATE groups SET status = 'open' WHERE id = r.group_id AND status = 'request_pending';
  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    SELECT user_id, 'supervisor_update', 'Supervisor request not accepted',
           CASE WHEN final = 'OPEN_POOL'
                THEN 'No supervisor accepted. The coordinator will place your group.'
                ELSE 'No supervisor accepted. You can send one more request.' END,
           '/supervisor', 'supervisor_request', p_request
      FROM group_members WHERE group_id = r.group_id AND member_role = 'student';
END $$ LANGUAGE plpgsql;

CREATE FUNCTION decline_supervisor_request(p_request BIGINT, p_supervisor BIGINT) RETURNS TEXT AS $$
DECLARE r supervisor_requests%ROWTYPE; nxt BIGINT;
BEGIN
  SELECT * INTO r FROM supervisor_requests WHERE request_id = p_request AND status = 'PENDING' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found or no longer pending'; END IF;
  UPDATE supervisor_request_preferences SET status = 'declined'
   WHERE request_id = p_request AND supervisor_id = p_supervisor AND status = 'holding';
  IF NOT FOUND THEN RAISE EXCEPTION 'This request is not with you'; END IF;

  SELECT supervisor_id INTO nxt FROM supervisor_request_preferences
   WHERE request_id = p_request AND status = 'waiting' ORDER BY preference_order LIMIT 1;
  IF nxt IS NULL THEN
    PERFORM close_supervisor_request(p_request);
    RETURN 'rejected';
  END IF;
  UPDATE supervisor_request_preferences SET status = 'holding' WHERE request_id = p_request AND supervisor_id = nxt;
  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    VALUES (nxt, 'supervisor_request_received', 'New group request',
            'A group sent you its FYP idea: ' || left(r.idea_1_title, 150), '/requests', 'supervisor_request', p_request);
  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    SELECT user_id, 'supervisor_update', 'Request passed on',
           'Your request now waits with ' || (SELECT full_name FROM users WHERE id = nxt) || '.',
           '/supervisor', 'supervisor_request', p_request
      FROM group_members WHERE group_id = r.group_id AND member_role = 'student';
  RETURN 'passed_to_next';
END $$ LANGUAGE plpgsql;

-- The holding supervisor accepts: he joins the SAME group record, the group is confirmed
CREATE FUNCTION accept_supervisor_request(p_request BIGINT, p_supervisor BIGINT,
                                          p_idea INT DEFAULT 1, p_domain VARCHAR DEFAULT NULL)
RETURNS VOID AS $$
DECLARE r supervisor_requests%ROWTYPE;
BEGIN
  SELECT * INTO r FROM supervisor_requests WHERE request_id = p_request AND status = 'PENDING' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found or no longer pending'; END IF;
  IF r.expires_at IS NOT NULL AND r.expires_at < now() THEN RAISE EXCEPTION 'This request has expired'; END IF;
  IF p_idea = 2 AND r.idea_2_title IS NULL THEN RAISE EXCEPTION 'The group sent only one idea'; END IF;
  UPDATE supervisor_request_preferences SET status = 'accepted'
   WHERE request_id = p_request AND supervisor_id = p_supervisor AND status = 'holding';
  IF NOT FOUND THEN RAISE EXCEPTION 'This request is not with you'; END IF;

  PERFORM confirm_group_supervisor(r.group_id, p_supervisor,
            CASE WHEN p_idea = 2 THEN r.idea_2_title ELSE r.idea_1_title END,
            CASE WHEN p_idea = 2 THEN r.idea_2_description ELSE r.idea_1_description END,
            p_domain);
  UPDATE supervisor_requests SET status = 'ACCEPTED', accepted_supervisor_id = p_supervisor, decided_at = now()
   WHERE request_id = p_request;
  UPDATE supervisor_request_preferences SET status = 'declined' WHERE request_id = p_request AND status = 'waiting';
END $$ LANGUAGE plpgsql;

-- Scheduled job (every few minutes): requests whose time is over
CREATE FUNCTION expire_supervisor_requests() RETURNS INT AS $$
DECLARE rid BIGINT; n INT := 0;
BEGIN
  FOR rid IN SELECT request_id FROM supervisor_requests WHERE status = 'PENDING' AND expires_at < now() LOOP
    PERFORM close_supervisor_request(rid);
    n := n + 1;
  END LOOP;
  RETURN n;
END $$ LANGUAGE plpgsql;

-- A student leaves (group back to 'open') or the group breaks up: the pending request is cancelled
CREATE FUNCTION cancel_request_on_group_change() RETURNS trigger AS $$
BEGIN
  UPDATE supervisor_requests SET status = 'CANCELLED', decided_at = now() WHERE group_id = NEW.id AND status = 'PENDING';
  UPDATE supervisor_request_preferences SET status = 'declined'
   WHERE status IN ('holding','waiting')
     AND request_id IN (SELECT request_id FROM supervisor_requests WHERE group_id = NEW.id AND status = 'CANCELLED');
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_cancel_request AFTER UPDATE OF status ON groups
    FOR EACH ROW WHEN (OLD.status = 'request_pending' AND NEW.status IN ('open','dissolved'))
    EXECUTE FUNCTION cancel_request_on_group_change();

-- Panels, defence feedback, meetings, AI reports
CREATE TABLE defense_panels (
    panel_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    panel_code     VARCHAR(50) NOT NULL UNIQUE,
    head_member_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    venue          VARCHAR(100) NOT NULL,
    defense_date   DATE NOT NULL,
    time_slot      VARCHAR(50) NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_panel_head BEFORE INSERT ON defense_panels FOR EACH ROW EXECUTE FUNCTION require_role('head_member_id','supervisor');
CREATE TABLE panel_members (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    panel_id      BIGINT NOT NULL REFERENCES defense_panels(panel_id) ON DELETE CASCADE,
    supervisor_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE (panel_id, supervisor_id)
);
CREATE TRIGGER trg_pm_role BEFORE INSERT ON panel_members FOR EACH ROW EXECUTE FUNCTION require_role('supervisor_id','supervisor');
CREATE TABLE panel_group_assignments (
    id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    panel_id BIGINT NOT NULL REFERENCES defense_panels(panel_id) ON DELETE CASCADE,
    group_id BIGINT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    UNIQUE (group_id)
);
CREATE TABLE defense_feedback (
    feedback_id  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    panel_id     BIGINT NOT NULL REFERENCES defense_panels(panel_id) ON DELETE CASCADE,
    group_id     BIGINT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    evaluator_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    comments     TEXT NOT NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE supervisor_audit_matrix (
    audit_id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    supervisor_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    group_id           BIGINT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    last_activity_date TIMESTAMPTZ,
    badge_status       VARCHAR(10) NOT NULL DEFAULT 'GREEN' CHECK (badge_status IN ('GREEN','YELLOW','RED')),
    UNIQUE (supervisor_id, group_id)
);
CREATE TABLE virtual_meetings (
    meeting_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    supervisor_id  BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    group_id       BIGINT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    meeting_link   VARCHAR(255) NOT NULL,
    scheduled_time TIMESTAMPTZ NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE ai_proposal_reports (
    report_id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    group_id                BIGINT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    proposal_text           TEXT NOT NULL,
    problem_statement_score INT NOT NULL CHECK (problem_statement_score BETWEEN 0 AND 100),
    methodology_score       INT NOT NULL CHECK (methodology_score BETWEEN 0 AND 100),
    solution_score          INT NOT NULL CHECK (solution_score BETWEEN 0 AND 100),
    overall_quality_score   INT NOT NULL CHECK (overall_quality_score BETWEEN 0 AND 100),
    betterment_suggestions  TEXT NOT NULL,
    generated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =====================================================================
-- 10c. NOTIFICATIONS CREATED BY THE DATABASE
--      (the screens only read the notifications table: bell, unread count, list)
-- =====================================================================
CREATE FUNCTION audience_students(p_batch VARCHAR, p_campus VARCHAR) RETURNS SETOF BIGINT AS $$
  SELECT id FROM users WHERE role = 'student' AND is_active
     AND (p_batch  IS NULL OR batch  = p_batch)
     AND (p_campus IS NULL OR campus = p_campus)
$$ LANGUAGE sql STABLE;

-- partner request received / declined (accepted is sent by accept_partner_request)
CREATE FUNCTION notify_partner_request() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    VALUES (NEW.to_user_id, 'partner_request_received', 'New partner request',
            (SELECT full_name FROM users WHERE id = NEW.from_user_id) || ' sent you a partner request.',
            '/partner-finder', 'partner_request', NEW.id);
  ELSIF NEW.status = 'declined' AND OLD.status = 'pending' THEN
    INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    VALUES (NEW.from_user_id, 'partner_request_declined', 'Request declined',
            (SELECT full_name FROM users WHERE id = NEW.to_user_id) || ' declined your partner request.',
            '/partner-finder', 'partner_request', NEW.id);
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_notify_pr_ins AFTER INSERT ON partner_requests FOR EACH ROW EXECUTE FUNCTION notify_partner_request();
CREATE TRIGGER trg_notify_pr_upd AFTER UPDATE OF status ON partner_requests FOR EACH ROW EXECUTE FUNCTION notify_partner_request();

-- weekly task given by the supervisor
CREATE FUNCTION notify_weekly_task() RETURNS trigger AS $$
BEGIN
  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    SELECT user_id, 'task_assigned', 'New weekly task', left(NEW.title, 250), '/weekly-tasks', 'weekly_task', NEW.id
      FROM group_members WHERE group_id = NEW.group_id AND member_role = 'student';
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_notify_task AFTER INSERT ON weekly_tasks FOR EACH ROW EXECUTE FUNCTION notify_weekly_task();

-- weekly log: submitted (to supervisor), confirmed / returned (to students)
CREATE FUNCTION notify_weekly_log() RETURNS trigger AS $$
BEGIN
  IF NEW.status = 'submitted' THEN
    INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
      SELECT user_id, 'log_submitted', 'Weekly log submitted',
             'The group submitted the log of week ' || NEW.week_number || '.', '/logs', 'weekly_log', NEW.id
        FROM group_members WHERE group_id = NEW.group_id AND member_role = 'supervisor';
  ELSIF NEW.status IN ('confirmed','returned') THEN
    INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
      SELECT user_id,
             CASE WHEN NEW.status = 'confirmed' THEN 'log_confirmed' ELSE 'log_returned' END,
             CASE WHEN NEW.status = 'confirmed' THEN 'Weekly log confirmed' ELSE 'Weekly log returned' END,
             'Week ' || NEW.week_number || CASE WHEN NEW.status = 'confirmed'
                  THEN ' log was confirmed by your supervisor.' ELSE ' log was returned. Please check the remarks.' END,
             '/weekly-log', 'weekly_log', NEW.id
        FROM group_members WHERE group_id = NEW.group_id AND member_role = 'student';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_notify_log AFTER UPDATE OF status ON weekly_logs
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION notify_weekly_log();

-- target reviewed by the supervisor
CREATE FUNCTION notify_target_review() RETURNS trigger AS $$
BEGIN
  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    SELECT user_id, 'evidence_verified', 'Target reviewed',
           left(NEW.title, 150) || ' is now: ' || replace(NEW.status, '_', ' '), '/targets', 'target', NEW.id
      FROM group_members WHERE group_id = NEW.group_id AND member_role = 'student';
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_notify_target AFTER UPDATE OF status ON targets
    FOR EACH ROW WHEN (NEW.status IN ('achieved','needs_more_evidence','rejected') AND OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION notify_target_review();

-- coordinator announcement
CREATE FUNCTION notify_announcement() RETURNS trigger AS $$
BEGIN
  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    SELECT u.id, 'announcement', 'New announcement', left(NEW.title, 250), '/announcements', 'announcement', NEW.id
      FROM users u
     WHERE u.is_active AND u.id <> NEW.coordinator_id
       AND ((NEW.audience = 'all'         AND u.role IN ('student','supervisor'))
         OR (NEW.audience = 'students'    AND u.role = 'student')
         OR (NEW.audience = 'supervisors' AND u.role = 'supervisor'))
       AND (NEW.audience_campus IS NULL OR u.campus = NEW.audience_campus)
       AND (NEW.audience_batch  IS NULL OR u.batch  = NEW.audience_batch);
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_notify_ann AFTER INSERT ON announcements FOR EACH ROW EXECUTE FUNCTION notify_announcement();

-- documents shared by the coordinator / supervisor
CREATE FUNCTION notify_document() RETURNS trigger AS $$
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
  ELSIF NEW.group_id IS NOT NULL AND urole = 'supervisor' THEN
    INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
      SELECT user_id, 'document_shared', 'Supervisor shared a document', left(NEW.title, 250), '/documents', 'document', NEW.id
        FROM group_members WHERE group_id = NEW.group_id AND member_role = 'student';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_notify_doc AFTER INSERT ON documents FOR EACH ROW EXECUTE FUNCTION notify_document();

-- group submits a required document: only a student of that group, version counts up by itself
CREATE FUNCTION prepare_submission() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM group_members WHERE group_id = NEW.group_id AND user_id = NEW.uploaded_by AND member_role = 'student') THEN
    RAISE EXCEPTION 'Only a student of the group can submit its document';
  END IF;
  SELECT coalesce(max(version), 0) + 1 INTO NEW.version
    FROM document_submissions WHERE req_id = NEW.req_id AND group_id = NEW.group_id;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_sub_prepare BEFORE INSERT ON document_submissions FOR EACH ROW EXECUTE FUNCTION prepare_submission();

CREATE FUNCTION notify_submission() RETURNS trigger AS $$
BEGIN
  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    SELECT c.id, 'document_submitted', 'Document submitted',
           (SELECT title FROM required_documents WHERE id = NEW.req_id) || ' (version ' || NEW.version || ')',
           '/submissions', 'document_submission', NEW.id
      FROM users c
     WHERE c.role = 'coordinator' AND c.is_active
       AND c.campus = (SELECT campus FROM users WHERE id = NEW.uploaded_by);
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_notify_sub AFTER INSERT ON document_submissions FOR EACH ROW EXECUTE FUNCTION notify_submission();

-- deadlines: students are told when a deadline is added, and again before it is due
CREATE FUNCTION notify_deadline() RETURNS trigger AS $$
BEGIN
  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    SELECT s, 'deadline_reminder', 'New deadline',
           left(NEW.title, 150) || ' - due ' || to_char(NEW.due_at, 'DD Mon YYYY'), '/dashboard', 'deadline', NEW.id
      FROM audience_students(NEW.audience_batch, NEW.audience_campus) s;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_notify_deadline AFTER INSERT ON deadlines FOR EACH ROW EXECUTE FUNCTION notify_deadline();

-- Scheduled job (once a day): remind every student about deadlines due within p_days days
CREATE FUNCTION send_deadline_reminders(p_days INT DEFAULT 2) RETURNS INT AS $$
DECLARE n INT;
BEGIN
  INSERT INTO notifications(user_id, type, title, message, link, entity_type, entity_id)
    SELECT s, 'deadline_reminder', 'Deadline coming up',
           left(d.title, 150) || ' - due ' || to_char(d.due_at, 'DD Mon YYYY HH24:MI'), '/dashboard', 'deadline_due', d.id
      FROM deadlines d, LATERAL audience_students(d.audience_batch, d.audience_campus) s
     WHERE d.due_at BETWEEN now() AND now() + make_interval(days => p_days)
       AND NOT EXISTS (SELECT 1 FROM notifications x
                        WHERE x.user_id = s AND x.entity_type = 'deadline_due' AND x.entity_id = d.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$ LANGUAGE plpgsql;

-- Bell: "mark as read" (NULL = all)
CREATE FUNCTION mark_notifications_read(p_user BIGINT, p_ids BIGINT[] DEFAULT NULL) RETURNS INT AS $$
DECLARE n INT;
BEGIN
  UPDATE notifications SET is_read = TRUE
   WHERE user_id = p_user AND NOT is_read AND (p_ids IS NULL OR id = ANY (p_ids));
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$ LANGUAGE plpgsql;

CREATE VIEW v_unread_notifications AS
SELECT user_id, count(*) AS unread FROM notifications WHERE NOT is_read GROUP BY user_id;

-- =====================================================================
-- 11. LOOKUP DATA
-- =====================================================================
INSERT INTO notification_types(type_code, description) VALUES
 ('partner_request_received','A student sent you a partner request'),
 ('partner_request_accepted','Your partner request was accepted'),
 ('partner_request_declined','Your partner request was declined'),
 ('group_member_left','A member left your group'),
 ('group_dissolved','Your group was dissolved'),
 ('supervisor_confirmed','A supervisor accepted your group'),
 ('group_number_assigned','Projex gave your group its number (panel group)'),
 ('supervisor_update','Update on your supervisor request (Projex)'),
 ('task_assigned','A weekly task was assigned (Projex)'),
 ('evidence_verified','Your evidence was reviewed by the supervisor (Projex)'),
 ('log_submitted','A weekly log is waiting for the supervisor'),
 ('log_confirmed','A weekly log was confirmed by the supervisor'),
 ('document_shared','The coordinator shared a new document'),
 ('announcement','The coordinator posted an announcement'),
 ('deadline_reminder','A deadline is coming up'),
 ('group_merge_requested','A group merge was requested (coordinator and the other group)'),
 ('group_merge_approved','The coordinator approved a group merge'),
 ('group_merge_rejected','The coordinator rejected a group merge'),
  ('log_ready','Your weekly log was created from the weekly task'),
 ('log_returned','The supervisor returned your weekly log'),
 ('document_submitted','A group submitted a required document'),
 ('supervisor_request_received','A group sent you a supervisor request');

INSERT INTO expertise_options (category, label) VALUES
    ('domain','Artificial Intelligence / Machine Learning'), ('domain','Web Development'),
    ('domain','Mobile Development'), ('domain','Data Science'), ('domain','Cybersecurity'),
    ('domain','Internet of Things'), ('domain','Cloud Computing'), ('domain','Game Development'),
    ('domain','UI / UX Design'), ('domain','Software Testing'),
    ('skill','Python'), ('skill','Java'), ('skill','JavaScript'), ('skill','TypeScript'),
    ('skill','C++'), ('skill','C#'), ('skill','SQL'), ('skill','HTML / CSS'),
    ('skill','Data Analysis'), ('skill','Machine Learning'), ('skill','UI Design'),
    ('skill','Technical Writing'), ('skill','Teamwork'), ('skill','Problem Solving'),
    ('tool','React'), ('tool','Node.js'), ('tool','Flutter'), ('tool','Django'),
    ('tool','FastAPI'), ('tool','Spring Boot'), ('tool','PostgreSQL'), ('tool','MySQL'),
    ('tool','MongoDB'), ('tool','Git / GitHub'), ('tool','Docker'), ('tool','Figma'),
    ('tool','Firebase'), ('tool','TensorFlow'), ('tool','PyTorch');

-- =====================================================================
-- 12. OPTIONAL vector indexes (enable later, needs pgvector >= 0.5)
-- =====================================================================
-- CREATE INDEX idx_profile_embedding ON student_profiles USING hnsw (embedding vector_cosine_ops);
-- CREATE INDEX idx_archive_embedding ON archive_projects USING hnsw (embedding vector_cosine_ops);
-- CREATE INDEX idx_gproject_embedding ON group_projects  USING hnsw (embedding vector_cosine_ops);

COMMIT;
