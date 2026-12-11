BEGIN;

ALTER TABLE student_profiles
    ADD COLUMN IF NOT EXISTS languages TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE student_profiles
    DROP CONSTRAINT IF EXISTS chk_languages_max;

ALTER TABLE student_profiles
    ADD CONSTRAINT chk_languages_max
    CHECK (cardinality(languages) <= 10);

CREATE INDEX IF NOT EXISTS idx_profile_languages
    ON student_profiles USING GIN (languages);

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

INSERT INTO expertise_options (category, label) VALUES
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

DELETE FROM expertise_options
WHERE category = 'skill'
  AND label IN ('C#', 'C++', 'Java', 'JavaScript', 'Python', 'SQL', 'TypeScript');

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


SELECT category, COUNT(*) AS total
FROM expertise_options
GROUP BY category
ORDER BY category;

SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = current_schema()
  AND table_name = 'student_profiles'
  AND column_name = 'languages';

SELECT category, label
FROM expertise_options
WHERE category NOT IN ('domain', 'language', 'skill', 'tool');

SELECT table_name
FROM information_schema.tables
WHERE table_schema = current_schema()
  AND table_name = 'signup_otps';
