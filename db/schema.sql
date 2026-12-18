CREATE TABLE IF NOT EXISTS questions (
  id text PRIMARY KEY, question text NOT NULL, answer text NOT NULL DEFAULT '',
  author text NOT NULL, category text NOT NULL, interrogative text NOT NULL DEFAULT '',
  relative_direction text NOT NULL DEFAULT '', value_score text NOT NULL DEFAULT '',
  action_value_rating text NOT NULL DEFAULT '', action_value_score text NOT NULL DEFAULT '',
  related_to text REFERENCES questions(id) ON DELETE SET NULL, inquiry_condition text NOT NULL DEFAULT '',
  created_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS responses (
  id text PRIMARY KEY, question_id text NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  author text NOT NULL, body text NOT NULL, relative_connection text NOT NULL DEFAULT '', created_at text NOT NULL
);
CREATE INDEX IF NOT EXISTS questions_created_at ON questions(created_at DESC);
CREATE INDEX IF NOT EXISTS responses_question ON responses(question_id);
CREATE INDEX IF NOT EXISTS questions_page ON questions(created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS questions_category_page ON questions(category,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS responses_question_page ON responses(question_id,created_at DESC,id DESC);
CREATE TABLE IF NOT EXISTS submission_receipts (
  client_key text NOT NULL, request_id text NOT NULL, kind text NOT NULL,
  record_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(client_key,request_id,kind)
);
CREATE INDEX IF NOT EXISTS receipts_time ON submission_receipts(created_at);
CREATE INDEX IF NOT EXISTS receipts_client_time ON submission_receipts(client_key,created_at);
-- A single short-lived transaction lock serializes submission admission.
-- Identical question text from distinct participants is never a duplicate criterion.
CREATE OR REPLACE FUNCTION submit_question(p_key text,p_request text,p_row jsonb)
RETURNS TABLE(status text,record_id text) LANGUAGE plpgsql AS $$
DECLARE existing_id text; admitted_at timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(428401);
  admitted_at := clock_timestamp();
  SELECT r.record_id INTO existing_id FROM submission_receipts r WHERE r.client_key=p_key AND r.request_id=p_request AND r.kind='question';
  IF existing_id IS NOT NULL THEN RETURN QUERY SELECT 'duplicate'::text,existing_id; RETURN; END IF;
  DELETE FROM submission_receipts WHERE created_at < admitted_at-interval '1 day';
  IF (SELECT count(*) FROM submission_receipts WHERE client_key=p_key AND created_at>=admitted_at-interval '1 minute')>=12
     OR (SELECT count(*) FROM submission_receipts WHERE created_at>=admitted_at-interval '1 minute')>=240 THEN
     RETURN QUERY SELECT 'rate_limited'::text,NULL::text; RETURN;
  END IF;
  IF p_row->>'relatedTo' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM questions WHERE id=p_row->>'relatedTo') THEN
     RETURN QUERY SELECT 'missing_reference'::text,NULL::text; RETURN;
  END IF;
  INSERT INTO questions(id,question,answer,author,category,interrogative,relative_direction,value_score,action_value_rating,action_value_score,related_to,inquiry_condition,created_at)
  VALUES(p_row->>'id',p_row->>'question',p_row->>'answer',p_row->>'author',p_row->>'category',p_row->>'interrogative',p_row->>'relativeDirection',p_row->>'valueScore',p_row->>'actionValueRating',p_row->>'actionValueScore',p_row->>'relatedTo',p_row->>'inquiryCondition',p_row->>'createdAt');
  INSERT INTO submission_receipts(client_key,request_id,kind,record_id,created_at)
  VALUES(p_key,p_request,'question',p_row->>'id',admitted_at);
  RETURN QUERY SELECT 'ok'::text,p_row->>'id';
END; $$;
CREATE OR REPLACE FUNCTION submit_response(p_key text,p_request text,p_row jsonb)
RETURNS TABLE(status text,record_id text) LANGUAGE plpgsql AS $$
DECLARE existing_id text; admitted_at timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(428401);
  admitted_at := clock_timestamp();
  SELECT r.record_id INTO existing_id FROM submission_receipts r WHERE r.client_key=p_key AND r.request_id=p_request AND r.kind='response';
  IF existing_id IS NOT NULL THEN RETURN QUERY SELECT 'duplicate'::text,existing_id; RETURN; END IF;
  DELETE FROM submission_receipts WHERE created_at < admitted_at-interval '1 day';
  IF (SELECT count(*) FROM submission_receipts WHERE client_key=p_key AND created_at>=admitted_at-interval '1 minute')>=12
     OR (SELECT count(*) FROM submission_receipts WHERE created_at>=admitted_at-interval '1 minute')>=240 THEN
     RETURN QUERY SELECT 'rate_limited'::text,NULL::text; RETURN;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM questions WHERE id=p_row->>'questionId') THEN
     RETURN QUERY SELECT 'missing_reference'::text,NULL::text; RETURN;
  END IF;
  INSERT INTO responses(id,question_id,author,body,relative_connection,created_at)
  VALUES(p_row->>'id',p_row->>'questionId',p_row->>'author',p_row->>'body',p_row->>'relativeConnection',p_row->>'createdAt');
  INSERT INTO submission_receipts(client_key,request_id,kind,record_id,created_at)
  VALUES(p_key,p_request,'response',p_row->>'id',admitted_at);
  RETURN QUERY SELECT 'ok'::text,p_row->>'id';
END; $$;
