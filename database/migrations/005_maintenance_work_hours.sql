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
