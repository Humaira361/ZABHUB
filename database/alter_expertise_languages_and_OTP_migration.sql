-- ZabHub: (1) add Programming Languages to student expertise
--         (2) add the signup_otps table for the e-mail OTP check at sign-up
-- Target option counts: domain=16, language=16, skill=16, tool=22 (70 total)
-- Preserves existing student profile data. Does NOT move values from saved
-- student_profiles.skills arrays into student_profiles.languages.
-- Recommended: take a database backup before running this migration.

BEGIN;

-- 1) Add the new profile field without changing existing profile values.
ALTER TABLE student_profiles
    ADD COLUMN IF NOT EXISTS languages TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE student_profiles
    DROP CONSTRAINT IF EXISTS chk_languages_max;

ALTER TABLE student_profiles
    ADD CONSTRAINT chk_languages_max
    CHECK (cardinality(languages) <= 10);

CREATE INDEX IF NOT EXISTS idx_profile_languages
    ON student_profiles USING GIN (languages);

-- 2) Replace the category CHECK constraint, regardless of its current name.
DO $$
DECLARE
    constraint_row RECORD;
BEGIN
    FOR constraint_row IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'expertise_options'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%category%'
    LOOP
        EXECUTE format(
            'ALTER TABLE expertise_options DROP CONSTRAINT %I',
            constraint_row.conname
        );
    END LOOP;
END $$;

ALTER TABLE expertise_options
    ADD CONSTRAINT expertise_options_category_check
    CHECK (category IN ('domain', 'language', 'skill', 'tool'));

-- 3) Seed the standardized set of 70 options. Safe to rerun.
INSERT INTO expertise_options (category, label) VALUES
-- Domains (16)
('domain', 'Artificial Intelligence / Machine Learning'),
('domain', 'Web Development'),
('domain', 'Mobile Development'),
('domain', 'Data Science'),
('domain', 'Cybersecurity'),
('domain', 'Internet of Things'),
('domain', 'Cloud Computing'),
('domain', 'Game Development'),
('domain', 'UI / UX Design'),
('domain', 'Software Testing'),
('domain', 'Natural Language Processing'),
('domain', 'Computer Vision'),
('domain', 'Blockchain'),
('domain', 'Augmented / Virtual Reality'),
('domain', 'Embedded Systems'),
('domain', 'DevOps'),
-- Programming Languages (16)
('language', 'Python'),
('language', 'Java'),
('language', 'JavaScript'),
('language', 'TypeScript'),
('language', 'C'),
('language', 'C++'),
('language', 'C#'),
('language', 'Dart'),
('language', 'Kotlin'),
('language', 'Swift'),
('language', 'PHP'),
('language', 'Go'),
('language', 'Rust'),
('language', 'SQL'),
('language', 'R'),
('language', 'MATLAB'),
-- Skills (16)
('skill', 'HTML / CSS'),
('skill', 'Data Analysis'),
('skill', 'Machine Learning'),
('skill', 'Deep Learning'),
('skill', 'UI Design'),
('skill', 'Technical Writing'),
('skill', 'Teamwork'),
('skill', 'Problem Solving'),
('skill', 'Project Management'),
('skill', 'Database Design'),
('skill', 'API Development'),
('skill', 'Software Testing'),
('skill', 'Communication'),
('skill', 'Research'),
('skill', 'Leadership'),
('skill', 'Requirements Analysis'),
-- Tools & Technologies (22)
('tool', 'React'),
('tool', 'Node.js'),
('tool', 'Flutter'),
('tool', 'Django'),
('tool', 'FastAPI'),
('tool', 'Spring Boot'),
('tool', 'PostgreSQL'),
('tool', 'MySQL'),
('tool', 'MongoDB'),
('tool', 'Git / GitHub'),
('tool', 'Docker'),
('tool', 'Figma'),
('tool', 'Firebase'),
('tool', 'TensorFlow'),
('tool', 'PyTorch'),
('tool', 'Postman'),
('tool', 'Jira'),
('tool', 'VS Code'),
('tool', 'Android Studio'),
('tool', 'Power BI'),
('tool', 'Jupyter'),
('tool', 'Tailwind CSS')
ON CONFLICT (category, label) DO NOTHING;

-- 4) Remove programming-language entries from the SKILL OPTIONS list only.
-- Existing student_profiles.skills arrays are intentionally left untouched.
DELETE FROM expertise_options
WHERE category = 'skill'
  AND label IN ('C#', 'C++', 'Java', 'JavaScript', 'Python', 'SQL', 'TypeScript');

-- 5) E-mail OTP at sign-up. The sign-up form (password already hashed) waits here
-- until the student types the correct code; then the account is created in "users".

CREATE TABLE IF NOT EXISTS signup_otps (
    email        VARCHAR(255) PRIMARY KEY,
    otp_hash     TEXT NOT NULL,
    form_data    JSONB NOT NULL,
    wrong_tries  INT NOT NULL DEFAULT 0,
    expires_at   TIMESTAMPTZ NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    sent_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);


COMMIT;

-- 6) Run/inspect these checks after the migration.
-- Expected counts: domain=16, language=16, skill=16, tool=22.
SELECT category, COUNT(*) AS total
FROM expertise_options
GROUP BY category
ORDER BY category;

-- Expected: one row with column_name = languages.
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = current_schema()
  AND table_name = 'student_profiles'
  AND column_name = 'languages';

-- Expected: no rows.
SELECT category, label
FROM expertise_options
WHERE category NOT IN ('domain', 'language', 'skill', 'tool');

-- Expected: one row with table_name = signup_otps.
SELECT table_name
FROM information_schema.tables
WHERE table_schema = current_schema()
  AND table_name = 'signup_otps';
