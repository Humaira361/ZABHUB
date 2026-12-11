

CREATE OR REPLACE FUNCTION add_supervisor_to_request(p_group BIGINT, p_student BIGINT, p_supervisor BIGINT)
RETURNS BIGINT AS $$
DECLARE rid BIGINT; n INT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM group_members WHERE group_id = p_group AND user_id = p_student AND member_role = 'student') THEN
    RAISE EXCEPTION 'You are not a student of this group';
  END IF;

  SELECT request_id INTO rid FROM supervisor_requests
   WHERE group_id = p_group AND status = 'PENDING' FOR UPDATE;
  IF rid IS NULL THEN
    RAISE EXCEPTION 'Your group has no pending request. Send the request with your two ideas first';
  END IF;

  SELECT count(*) INTO n FROM supervisor_request_preferences WHERE request_id = rid;
  IF n >= 3 THEN
    RAISE EXCEPTION 'You already asked 3 advisors. That is the maximum';
  END IF;

  IF EXISTS (SELECT 1 FROM supervisor_request_preferences WHERE request_id = rid AND supervisor_id = p_supervisor) THEN
    RAISE EXCEPTION 'You already sent this request to this advisor';
  END IF;

  INSERT INTO supervisor_request_preferences(request_id, supervisor_id, preference_order, status)
  VALUES (rid, p_supervisor, n + 1, 'waiting');
  RETURN rid;
END $$ LANGUAGE plpgsql;
