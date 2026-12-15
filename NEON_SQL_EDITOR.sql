-- Morgana Kitnets. Cole este arquivo inteiro no SQL Editor do Neon.
-- Gerado a partir das migrações versionadas por scripts/export-neon-sql.mjs.
BEGIN;
SELECT pg_advisory_xact_lock(47512311);
CREATE TABLE IF NOT EXISTS schema_migrations (
  file text PRIMARY KEY,
  applied_at timestamptz DEFAULT now()
);

DO $morgana_migrations$
BEGIN
  IF to_regclass('users') IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM schema_migrations WHERE file = '001_initial.sql') THEN
    RAISE EXCEPTION 'Banco com tabelas existentes e sem histórico de migrações. Escolha um banco vazio ou confirme a versão do esquema instalado.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE file = '001_initial.sql') THEN
    EXECUTE $migration_0$
CREATE TABLE roles (name text PRIMARY KEY);
INSERT INTO roles VALUES ('admin'),('owner'),('resident');
CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, email text NOT NULL UNIQUE,
 password_hash text NOT NULL, role text NOT NULL REFERENCES roles(name), active boolean NOT NULL DEFAULT true,
 must_change_password boolean NOT NULL DEFAULT false
);
CREATE TABLE user_permissions (
 user_id uuid REFERENCES users(id), permission text NOT NULL CHECK (permission IN ('manage_settings', 'manage_rentals', 'manage_maintenance')),
 PRIMARY KEY(user_id, permission)
);
CREATE TABLE sessions (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions(user_id);
CREATE TABLE login_limits (scope text PRIMARY KEY, attempts integer NOT NULL, expires_at timestamptz NOT NULL);
CREATE TABLE properties (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, street text NOT NULL, number text NOT NULL DEFAULT '',
 complement text NOT NULL DEFAULT '', district text NOT NULL, city text NOT NULL, state text NOT NULL,
 postal_code text NOT NULL DEFAULT '', description text NOT NULL DEFAULT '', features text NOT NULL DEFAULT '',
 notes text NOT NULL DEFAULT '', active boolean NOT NULL DEFAULT true
);
CREATE TABLE units (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), property_id uuid NOT NULL REFERENCES properties(id),
 name text NOT NULL, description text NOT NULL DEFAULT '', features text NOT NULL DEFAULT '',
 rooms integer NOT NULL DEFAULT 1 CHECK (rooms >= 1), bathroom boolean NOT NULL DEFAULT true,
 kitchen boolean NOT NULL DEFAULT true, furnished boolean NOT NULL DEFAULT false,
 rent numeric(12,2) NOT NULL CHECK (rent >= 0), fees numeric(12,2) NOT NULL DEFAULT 0 CHECK (fees >= 0),
 due_day integer NOT NULL DEFAULT 5 CHECK (due_day BETWEEN 1 AND 31),
 status text NOT NULL CHECK (status IN ('Disponível','Reservada','Ocupada','Em manutenção','Inativa')),
 UNIQUE(property_id, name)
);
CREATE TABLE residents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid UNIQUE REFERENCES users(id),
 name text NOT NULL, phone text NOT NULL, email text NOT NULL DEFAULT '',
 notes text NOT NULL DEFAULT '', active boolean NOT NULL DEFAULT true
);
CREATE TABLE leases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), unit_id uuid NOT NULL REFERENCES units(id),
 resident_id uuid NOT NULL REFERENCES residents(id), started_on date NOT NULL, ended_on date,
 rent numeric(12,2) NOT NULL CHECK (rent >= 0), due_day integer NOT NULL CHECK (due_day BETWEEN 1 AND 31),
 CHECK (ended_on IS NULL OR ended_on >= started_on)
);
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE leases ADD CONSTRAINT leases_unit_period_excl EXCLUDE USING gist
 (unit_id WITH =, daterange(started_on, ended_on, '[]') WITH &&);
ALTER TABLE leases ADD CONSTRAINT leases_resident_period_excl EXCLUDE USING gist
 (resident_id WITH =, daterange(started_on, ended_on, '[]') WITH &&);
CREATE TABLE rental_charges (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), lease_id uuid NOT NULL REFERENCES leases(id),
 month date NOT NULL CHECK (extract(day from month) = 1), base numeric(12,2) NOT NULL CHECK (base >= 0),
 fees numeric(12,2) NOT NULL CHECK (fees >= 0), discount numeric(12,2) NOT NULL CHECK (discount BETWEEN 0 AND base + fees),
 due_on date NOT NULL, notes text NOT NULL DEFAULT '', UNIQUE(lease_id, month)
);
CREATE TABLE rental_payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), charge_id uuid NOT NULL REFERENCES rental_charges(id),
 amount numeric(12,2) NOT NULL CHECK (amount > 0), paid_on date NOT NULL, recorded_by uuid NOT NULL REFERENCES users(id),
 notes text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rental_payments_charge_idx ON rental_payments(charge_id);
CREATE TABLE pix_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK (id), key text NOT NULL DEFAULT '', key_type text NOT NULL DEFAULT '',
 beneficiary text NOT NULL DEFAULT '', bank text NOT NULL DEFAULT '', instructions text NOT NULL DEFAULT ''
);
INSERT INTO pix_settings DEFAULT VALUES;
CREATE TABLE app_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK (id), caretaker_phone text NOT NULL DEFAULT '',
 public_phone text NOT NULL DEFAULT '', public_email text NOT NULL DEFAULT ''
);
INSERT INTO app_settings DEFAULT VALUES;
CREATE TABLE listings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), unit_id uuid NOT NULL UNIQUE REFERENCES units(id),
 title text NOT NULL, description text NOT NULL, price numeric(12,2) CHECK (price >= 0),
 published boolean NOT NULL DEFAULT false, show_district boolean NOT NULL DEFAULT true
);
CREATE TABLE maintenance_tickets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), number integer GENERATED ALWAYS AS IDENTITY UNIQUE,
 resident_id uuid NOT NULL REFERENCES residents(id), unit_id uuid NOT NULL REFERENCES units(id),
 category text NOT NULL, location text NOT NULL, description text NOT NULL,
 priority text NOT NULL CHECK (priority IN ('Normal','Alta','Urgente')),
 status text NOT NULL DEFAULT 'Aberto' CHECK (status IN ('Aberto','Em análise','Aguardando atendimento','Em andamento','Aguardando material','Concluído','Cancelado')),
 assigned_to uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(),
 started_at timestamptz, closed_at timestamptz, resolution text, outcome text, extra_problem boolean,
 materials text, final_notes text
);
CREATE INDEX tickets_resident_idx ON maintenance_tickets(resident_id);
CREATE INDEX tickets_unit_idx ON maintenance_tickets(unit_id);
CREATE TABLE ticket_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ticket_id uuid NOT NULL REFERENCES maintenance_tickets(id),
 actor_id uuid NOT NULL REFERENCES users(id), detail text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ticket_history_ticket_idx ON ticket_history(ticket_id);
CREATE TABLE media (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), object_key text NOT NULL UNIQUE,
 mime text NOT NULL, bytes integer NOT NULL CHECK (bytes > 0),
 position integer NOT NULL DEFAULT 0 CHECK (position >= 0), uploaded_by uuid NOT NULL REFERENCES users(id)
);
CREATE TABLE property_photos (media_id uuid PRIMARY KEY REFERENCES media(id), property_id uuid NOT NULL REFERENCES properties(id));
CREATE TABLE listing_photos (media_id uuid PRIMARY KEY REFERENCES media(id), listing_id uuid NOT NULL REFERENCES listings(id));
CREATE TABLE ticket_attachments (
 media_id uuid PRIMARY KEY REFERENCES media(id), ticket_id uuid NOT NULL REFERENCES maintenance_tickets(id),
 phase text NOT NULL CHECK (phase IN ('Solicitação','Antes','Depois'))
);
CREATE TABLE work_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK (id), hourly_rate numeric(12,2) NOT NULL DEFAULT 0 CHECK (hourly_rate >= 0),
 rent_percent numeric(5,2) NOT NULL DEFAULT 50 CHECK (rent_percent BETWEEN 0 AND 100)
);
INSERT INTO work_settings DEFAULT VALUES;
CREATE TABLE work_days (
 user_id uuid NOT NULL REFERENCES users(id), work_date date NOT NULL,
 rent_percent numeric(5,2) NOT NULL CHECK (rent_percent BETWEEN 0 AND 100),
 PRIMARY KEY(user_id, work_date)
);
CREATE TABLE work_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
 work_date date NOT NULL, started_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz,
 hourly_rate numeric(12,2) NOT NULL CHECK (hourly_rate >= 0),
 FOREIGN KEY(user_id, work_date) REFERENCES work_days(user_id, work_date),
 CHECK (ended_at IS NULL OR ended_at >= started_at)
);
CREATE UNIQUE INDEX work_one_open_session ON work_sessions(user_id) WHERE ended_at IS NULL;
CREATE TABLE work_discounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, work_date date NOT NULL,
 amount numeric(12,2) NOT NULL CHECK (amount > 0), reason text NOT NULL, notes text NOT NULL DEFAULT '',
 created_by uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
 FOREIGN KEY(user_id, work_date) REFERENCES work_days(user_id, work_date)
);
CREATE INDEX work_sessions_day_idx ON work_sessions(work_date);
CREATE INDEX work_discounts_day_idx ON work_discounts(work_date);
CREATE TABLE activity_logs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid NOT NULL REFERENCES users(id), action text NOT NULL,
 entity text NOT NULL, entity_id uuid, detail jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
$migration_0$;
    INSERT INTO schema_migrations (file) VALUES ('001_initial.sql');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE file = '002_ticket_context.sql') THEN
    EXECUTE $migration_1$
ALTER TABLE maintenance_tickets
  ADD COLUMN reported_resident_name text,
  ADD COLUMN reported_phone text,
  ADD COLUMN reported_property_name text,
  ADD COLUMN reported_unit_name text,
  ADD COLUMN reported_address text;

UPDATE maintenance_tickets t
SET reported_resident_name = r.name,
    reported_phone = r.phone,
    reported_property_name = p.name,
    reported_unit_name = u.name,
    reported_address = concat_ws(', ', p.street, nullif(p.number, ''), nullif(p.complement, ''),
      p.district, p.city, p.state, nullif(p.postal_code, ''))
FROM residents r, units u JOIN properties p ON p.id = u.property_id
WHERE r.id = t.resident_id AND u.id = t.unit_id;
$migration_1$;
    INSERT INTO schema_migrations (file) VALUES ('002_ticket_context.sql');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE file = '003_payment_report_index.sql') THEN
    EXECUTE $migration_2$
CREATE INDEX rental_payments_paid_on_idx ON rental_payments(paid_on);
$migration_2$;
    INSERT INTO schema_migrations (file) VALUES ('003_payment_report_index.sql');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE file = '004_operational_access.sql') THEN
    EXECUTE $migration_3$
INSERT INTO roles (name) VALUES ('caretaker');

CREATE TABLE management_recovery (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  token_hash text NOT NULL CHECK (length(token_hash) = 64),
  email text NOT NULL,
  expires_at timestamptz NOT NULL
);
$migration_3$;
    INSERT INTO schema_migrations (file) VALUES ('004_operational_access.sql');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE file = '005_maintenance_work_hours.sql') THEN
    EXECUTE $migration_4$
ALTER TABLE work_sessions
  ADD COLUMN maintenance_ticket_id uuid REFERENCES maintenance_tickets(id),
  ADD COLUMN recorded_at timestamptz NOT NULL DEFAULT clock_timestamp();

CREATE INDEX work_sessions_user_started_idx ON work_sessions(user_id, started_at);
CREATE INDEX work_sessions_maintenance_ticket_idx ON work_sessions(maintenance_ticket_id)
  WHERE maintenance_ticket_id IS NOT NULL;

CREATE VIEW work_session_hours AS
SELECT s.*,
       t.number AS ticket_number,
       CASE
         WHEN s.ended_at IS NULL THEN 0
         WHEN s.maintenance_ticket_id IS NULL THEN floor(extract(epoch FROM s.ended_at - s.started_at))
         ELSE floor(coalesce((
           SELECT sum(extract(epoch FROM upper(remaining.slot) - lower(remaining.slot)))
           FROM unnest(
             tstzmultirange(tstzrange(s.started_at, s.ended_at)) - coalesce((
               SELECT range_agg(tstzrange(other.started_at, other.ended_at))
               FROM work_sessions other
               WHERE other.user_id = s.user_id
                 AND other.started_at < s.ended_at
                 AND (other.ended_at IS NULL OR other.ended_at > s.started_at)
                 AND (other.maintenance_ticket_id IS NULL OR (other.recorded_at, other.id) < (s.recorded_at, s.id))
             ), '{}'::tstzmultirange)
           ) AS remaining(slot)
         ), 0))
       END AS counted_seconds
FROM work_sessions s
LEFT JOIN maintenance_tickets t ON t.id = s.maintenance_ticket_id;
$migration_4$;
    INSERT INTO schema_migrations (file) VALUES ('005_maintenance_work_hours.sql');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE file = '006_work_rent_and_cleaning.sql') THEN
    EXECUTE $migration_5$
INSERT INTO roles(name) VALUES ('cleaner') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS work_rent_settlements (
  user_id uuid NOT NULL REFERENCES users(id),
  month date NOT NULL CHECK (extract(day FROM month)=1),
  settled_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  settled_by uuid NOT NULL REFERENCES users(id),
  PRIMARY KEY (user_id, month)
);
$migration_5$;
    INSERT INTO schema_migrations (file) VALUES ('006_work_rent_and_cleaning.sql');
  END IF;
END
$morgana_migrations$;

COMMIT;

SELECT file, applied_at FROM schema_migrations ORDER BY file;
