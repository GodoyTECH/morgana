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
