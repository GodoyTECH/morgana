-- Execute no SQL Editor do banco que está em DATABASE_URL no Netlify.
-- Requer a instalação original do Morgana. A última tabela contém segredos de uso pessoal.
BEGIN;
SELECT pg_advisory_xact_lock(47512311);
DO $install$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM schema_migrations WHERE file = '004_operational_access.sql') THEN
    INSERT INTO roles (name) VALUES ('caretaker');
    CREATE TABLE management_recovery (
      id boolean PRIMARY KEY DEFAULT true CHECK (id),
      token_hash text NOT NULL CHECK (length(token_hash) = 64),
      email text NOT NULL,
      expires_at timestamptz NOT NULL
    );
    INSERT INTO schema_migrations (file) VALUES ('004_operational_access.sql');
  END IF;
END
$install$;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
COMMIT;

WITH recuperacao AS MATERIALIZED (
  SELECT 'gestao@morgana.example'::text AS email, encode(gen_random_bytes(32),'hex') AS codigo
),
convite AS (
  INSERT INTO management_recovery (id, token_hash, email, expires_at)
  SELECT true, encode(digest(codigo,'sha256'),'hex'), email, now() + interval '30 minutes' FROM recuperacao
  ON CONFLICT (id) DO UPDATE SET token_hash=excluded.token_hash,email=excluded.email,expires_at=excluded.expires_at
  RETURNING email
),
perfis(email, nome, perfil) AS (
  VALUES ('zelador@morgana.example','Zelador','caretaker'), ('moradora@morgana.example','Beatriz Demo','resident')
),
segredos AS MATERIALIZED (
  SELECT perfis.*, 'Mk!' || encode(gen_random_bytes(20),'hex') AS senha FROM perfis
),
contas AS (
  INSERT INTO users (name,email,password_hash,role,active,must_change_password)
  SELECT nome,email,crypt(senha,gen_salt('bf',12)),perfil,true,true FROM segredos
  ON CONFLICT (email) DO UPDATE SET password_hash=excluded.password_hash,active=true,must_change_password=true
  WHERE users.role=excluded.role
  RETURNING id,email,role
),
sessoes AS (
  DELETE FROM sessions WHERE user_id IN (SELECT id FROM contas)
),
limites AS (
  DELETE FROM login_limits WHERE scope IN (SELECT encode(digest('email:'||email,'sha256'),'hex') FROM contas)
),
moradora AS (
  INSERT INTO residents (user_id,name,phone,email)
  SELECT id,'Beatriz Demo','',email FROM contas WHERE role='resident'
  ON CONFLICT (user_id) DO UPDATE SET active=true
  RETURNING id
),
data_local AS (
  SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS hoje
),
falta_locacao AS (
  SELECT m.id, d.hoje FROM moradora m CROSS JOIN data_local d
  WHERE NOT EXISTS (SELECT 1 FROM leases l WHERE l.resident_id=m.id AND l.ended_on IS NULL)
),
imovel_demo AS (
  INSERT INTO properties(name,street,district,city,state,notes)
  SELECT 'Morgana — teste de acesso','Rua de Demonstração','Demonstração','São Paulo','SP','Unidade fictícia para testar o portal.'
  WHERE EXISTS (SELECT 1 FROM falta_locacao)
  RETURNING id
),
unidade_demo AS (
  INSERT INTO units(property_id,name,rent,due_day,status)
  SELECT id,'Demo Moradora',0,5,'Ocupada' FROM imovel_demo
  RETURNING id
),
vinculo AS (
  INSERT INTO leases(unit_id,resident_id,started_on,rent,due_day)
  SELECT u.id, f.id, f.hoje,0,5 FROM unidade_demo u CROSS JOIN falta_locacao f
)
SELECT r.email,'Código para /recuperar-gestao' AS uso,r.codigo AS valor
FROM recuperacao r JOIN convite c USING(email)
UNION ALL
SELECT c.email,'Senha temporária para entrar',s.senha
FROM contas c JOIN segredos s USING(email)
ORDER BY email;
