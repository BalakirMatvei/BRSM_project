ALTER TABLE profiles ADD COLUMN role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'organizer', 'admin'));

UPDATE profiles SET role = 'admin'
WHERE tg_id IN (SELECT tg_id FROM admins WHERE role IN ('admin', 'superadmin'));

UPDATE profiles SET role = 'organizer'
WHERE role = 'student'
  AND tg_id IN (SELECT tg_id FROM user_roles WHERE role = 'organizer');
