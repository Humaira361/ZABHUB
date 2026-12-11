BEGIN;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS fyp_result_uploaded BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS fyp_results (
    zab_id           VARCHAR(20)  PRIMARY KEY,
    full_name        VARCHAR(120),
    batch            VARCHAR(20)  NOT NULL,
    result_uploaded  BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

ALTER TABLE fyp_results ALTER COLUMN result_uploaded SET DEFAULT TRUE;

INSERT INTO fyp_results (zab_id, full_name, batch, result_uploaded) VALUES
    ('2112001', 'Test Student 21-A', '2021', TRUE),
    ('2112002', 'Test Student 21-B', '2021', TRUE),
    ('2112003', 'Test Student 21-C', '2021', TRUE),
    ('2112004', 'Test Student 21-D', '2021', TRUE),
    ('2212001', 'Test Student 22-A', '2022', TRUE),
    ('2212002', 'Test Student 22-B', '2022', TRUE),
    ('2212003', 'Test Student 22-C', '2022', TRUE),
    ('2212004', 'Test Student 22-D', '2022', False)
ON CONFLICT (zab_id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        batch = EXCLUDED.batch,
        result_uploaded = EXCLUDED.result_uploaded;

COMMIT;
