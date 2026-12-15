INSERT INTO roles(name) VALUES ('cleaner') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS work_rent_settlements (
  user_id uuid NOT NULL REFERENCES users(id),
  month date NOT NULL CHECK (extract(day FROM month)=1),
  settled_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  settled_by uuid NOT NULL REFERENCES users(id),
  PRIMARY KEY (user_id, month)
);
