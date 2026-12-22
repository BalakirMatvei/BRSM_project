ALTER TABLE events ADD COLUMN direction TEXT;
UPDATE events SET direction = 'volunteer' WHERE kind = 'volunteer' AND direction IS NULL;
