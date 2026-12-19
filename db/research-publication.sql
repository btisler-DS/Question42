BEGIN;
SELECT pg_advisory_xact_lock(428401);

CREATE TABLE IF NOT EXISTS q42_publication_baseline (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  excluded_question_id text NOT NULL,
  excluded_response_id text NOT NULL,
  activated_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS q42_publication_observations (
  ordinal bigint PRIMARY KEY CHECK (ordinal > 0),
  kind text NOT NULL CHECK (kind IN ('question', 'response')),
  record_id text NOT NULL,
  source_ordinal bigint REFERENCES q42_publication_observations(ordinal),
  payload jsonb NOT NULL,
  payload_sha text NOT NULL CHECK (payload_sha ~ '^[a-f0-9]{64}$'),
  chain_sha text NOT NULL CHECK (chain_sha ~ '^[a-f0-9]{64}$'),
  published_at timestamptz NOT NULL,
  UNIQUE (kind, record_id),
  CHECK ((kind = 'question' AND source_ordinal IS NULL) OR (kind = 'response' AND source_ordinal < ordinal AND source_ordinal IS NOT NULL))
);

CREATE OR REPLACE FUNCTION q42_publication_immutable() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  RAISE EXCEPTION 'Question42 published observations and their baseline are append-only';
END;
$$;

DROP TRIGGER IF EXISTS q42_publication_baseline_immutable ON q42_publication_baseline;
CREATE TRIGGER q42_publication_baseline_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON q42_publication_baseline
FOR EACH STATEMENT EXECUTE FUNCTION q42_publication_immutable();
DROP TRIGGER IF EXISTS q42_publication_observations_immutable ON q42_publication_observations;
CREATE TRIGGER q42_publication_observations_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON q42_publication_observations
FOR EACH STATEMENT EXECUTE FUNCTION q42_publication_immutable();

CREATE OR REPLACE FUNCTION q42_activate_publication(p_question_id text, p_response_id text, question_sha text, response_sha text)
RETURNS timestamptz LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE activation_time timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(428401);
  LOCK TABLE questions, responses IN SHARE ROW EXCLUSIVE MODE;
  IF EXISTS (SELECT 1 FROM q42_publication_baseline) THEN
    RAISE EXCEPTION 'Question42 publication has already been initialized';
  END IF;
  IF (SELECT count(*) FROM questions) <> 1 OR (SELECT count(*) FROM responses) <> 1
    OR NOT EXISTS (SELECT 1 FROM questions q WHERE q.id = p_question_id
      AND encode(sha256(convert_to(to_jsonb(q)::text, 'UTF8')), 'hex') = question_sha)
    OR NOT EXISTS (SELECT 1 FROM responses r WHERE r.id = p_response_id AND r.question_id = p_question_id
      AND encode(sha256(convert_to(to_jsonb(r)::text, 'UTF8')), 'hex') = response_sha)
    OR EXISTS (SELECT 1 FROM q42_publication_observations)
  THEN RAISE EXCEPTION 'Question42 baseline differs from the verified test pair'; END IF;
  activation_time := clock_timestamp();
  INSERT INTO q42_publication_baseline VALUES (true, p_question_id, p_response_id, activation_time);
  RETURN activation_time;
END;
$$;

CREATE OR REPLACE FUNCTION q42_capture_observation() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE entry_kind text; entry_payload jsonb; source_sequence bigint; prior_sequence bigint; prior_chain text; entry_sha text;
BEGIN
  PERFORM pg_advisory_xact_lock(428401);
  IF NOT EXISTS (SELECT 1 FROM q42_publication_baseline) THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    IF TG_OP = 'TRUNCATE' THEN RETURN NULL; END IF;
    RETURN NEW;
  END IF;
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Question42 accepted observations cannot be changed'; END IF;
  IF current_setting('question42.research_admission', true) IS DISTINCT FROM 'public-v1' THEN
    RAISE EXCEPTION 'Question42 requires the public participation admission path';
  END IF;
  IF NEW.id !~ '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$' OR
    NEW.created_at !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$' THEN
    RAISE EXCEPTION 'Question42 observation identity is invalid';
  END IF;
  IF TG_TABLE_NAME = 'questions' THEN
    entry_kind := 'question';
    IF length(NEW.question) = 0 OR length(NEW.author) = 0
      OR NEW.related_to IS NOT NULL OR NEW.interrogative <> '' OR NEW.inquiry_condition <> ''
      OR NEW.relative_direction <> '' OR NEW.value_score <> '' OR NEW.action_value_rating <> '' OR NEW.action_value_score <> ''
      OR NEW.category NOT IN ('','Art','Business','Computing','Family','Government','Integrity','Life','Personally','Philosophy','Relationships','Spirituality','Trust')
    THEN RAISE EXCEPTION 'Question42 question does not match the observation model'; END IF;
    entry_payload := jsonb_build_object('questionId',NEW.id,'originalQuestion',NEW.question,'proposedSolution',NEW.answer,
      'displayName',NEW.author,'category',NULLIF(NEW.category,''),'submittedAt',NEW.created_at);
  ELSE
    entry_kind := 'response';
    SELECT ordinal INTO source_sequence FROM q42_publication_observations WHERE kind = 'question' AND record_id = NEW.question_id;
    IF source_sequence IS NULL OR length(NEW.body) = 0 OR length(NEW.author) = 0 OR NEW.relative_connection <> '' THEN
      RAISE EXCEPTION 'Question42 response does not match the observation model';
    END IF;
    entry_payload := jsonb_build_object('responseId',NEW.id,'sourceQuestionId',NEW.question_id,'responseText',NEW.body,
      'displayName',NEW.author,'submittedAt',NEW.created_at);
  END IF;
  SELECT ordinal, chain_sha INTO prior_sequence, prior_chain FROM q42_publication_observations ORDER BY ordinal DESC LIMIT 1;
  prior_chain := coalesce(prior_chain, encode(sha256(convert_to('question42-observations@1:actual-v1:0','UTF8')),'hex'));
  entry_sha := encode(sha256(convert_to(entry_payload::text,'UTF8')),'hex');
  INSERT INTO q42_publication_observations VALUES (coalesce(prior_sequence,0) + 1, entry_kind, NEW.id, source_sequence,
    entry_payload, entry_sha, encode(sha256(convert_to(prior_chain || ':' || entry_sha,'UTF8')),'hex'), clock_timestamp());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS q42_capture_question ON questions;
CREATE TRIGGER q42_capture_question AFTER INSERT OR UPDATE OR DELETE ON questions
FOR EACH ROW EXECUTE FUNCTION q42_capture_observation();
DROP TRIGGER IF EXISTS q42_capture_response ON responses;
CREATE TRIGGER q42_capture_response AFTER INSERT OR UPDATE OR DELETE ON responses
FOR EACH ROW EXECUTE FUNCTION q42_capture_observation();
DROP TRIGGER IF EXISTS q42_protect_question_truncate ON questions;
CREATE TRIGGER q42_protect_question_truncate BEFORE TRUNCATE ON questions
FOR EACH STATEMENT EXECUTE FUNCTION q42_capture_observation();
DROP TRIGGER IF EXISTS q42_protect_response_truncate ON responses;
CREATE TRIGGER q42_protect_response_truncate BEFORE TRUNCATE ON responses
FOR EACH STATEMENT EXECUTE FUNCTION q42_capture_observation();

CREATE OR REPLACE FUNCTION q42_publication_require_capture() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF pg_trigger_depth() <> 2 OR current_setting('question42.research_admission', true) IS DISTINCT FROM 'public-v1' THEN
    RAISE EXCEPTION 'Question42 raw observations must come from the accepted contribution trigger';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS q42_publication_require_capture ON q42_publication_observations;
CREATE TRIGGER q42_publication_require_capture BEFORE INSERT ON q42_publication_observations
FOR EACH ROW EXECUTE FUNCTION q42_publication_require_capture();

CREATE OR REPLACE FUNCTION q42_submit_public_question(p_key text, p_request text, p_row jsonb)
RETURNS TABLE(status text, record_id text) LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(428401);
  IF NOT EXISTS (SELECT 1 FROM q42_publication_baseline) THEN
    RETURN QUERY SELECT 'research_inactive'::text, NULL::text; RETURN;
  END IF;
  PERFORM set_config('question42.research_admission', 'public-v1', true);
  RETURN QUERY SELECT * FROM submit_question(p_key, p_request, p_row);
  PERFORM set_config('question42.research_admission', '', true);
END;
$$;

CREATE OR REPLACE FUNCTION q42_submit_public_response(p_key text, p_request text, p_row jsonb)
RETURNS TABLE(status text, record_id text) LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(428401);
  IF NOT EXISTS (SELECT 1 FROM q42_publication_baseline) THEN
    RETURN QUERY SELECT 'research_inactive'::text, NULL::text; RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM q42_publication_observations o WHERE o.kind = 'question' AND o.record_id = p_row->>'questionId') THEN
    RETURN QUERY SELECT 'missing_reference'::text, NULL::text; RETURN;
  END IF;
  PERFORM set_config('question42.research_admission', 'public-v1', true);
  RETURN QUERY SELECT * FROM submit_response(p_key, p_request, p_row);
  PERFORM set_config('question42.research_admission', '', true);
END;
$$;

REVOKE ALL ON q42_publication_baseline, q42_publication_observations FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION q42_activate_publication(text,text,text,text),
  q42_submit_public_question(text,text,jsonb), q42_submit_public_response(text,text,jsonb) FROM PUBLIC;
COMMIT;
