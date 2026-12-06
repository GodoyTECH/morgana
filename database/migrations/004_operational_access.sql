INSERT INTO roles (name) VALUES ('caretaker');

CREATE TABLE management_recovery (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  token_hash text NOT NULL CHECK (length(token_hash) = 64),
  email text NOT NULL,
  expires_at timestamptz NOT NULL
);
