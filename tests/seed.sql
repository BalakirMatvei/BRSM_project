DELETE FROM rate_limits;
DELETE FROM user_roles;
DELETE FROM attendance;
DELETE FROM qr_nonces;
DELETE FROM user_achievements;
DELETE FROM admin_audit;
DELETE FROM anonymous_stats;
DELETE FROM event_reminders;
DELETE FROM event_signups;
DELETE FROM events;
DELETE FROM student_brigades;
DELETE FROM activity_points;
DELETE FROM activity_stats;
DELETE FROM sessions;
DELETE FROM login_attempts;
DELETE FROM admins;
DELETE FROM profiles;

INSERT INTO user_roles (tg_id, role, granted_by, granted_at) VALUES (900008, 'organizer', 900002, '2026-12-01T10:00:00Z');

INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash, can_notify, consent_at, role)
VALUES (900001, 'Иванов Иван Иванович', 2, 'Математики и информатики', 'СДП-ИИ-261', '734991', '375291234567', 'ivanov.i', NULL, 1, '2026-12-01T10:00:00Z', 'student');
INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash, can_notify, consent_at, role)
VALUES (900002, 'Петрова Мария Сергеевна', 3, 'Педагогический', 'ФК-21', '735002', '375331112233', 'petrova.m', NULL, 1, '2026-12-01T10:00:00Z', 'admin');
INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash, can_notify, consent_at, role)
VALUES (900006, 'Смирнова Анна Дмитриевна', 1, 'Филологический', 'РФ-11', '735006', '375291112244', 'smirnova.a', NULL, 1, '2026-12-01T10:00:00Z', 'student');
INSERT INTO profiles (tg_id, full_name, course, faculty, group_name, brsm_ticket, phone, login, password_hash, can_notify, consent_at, role)
VALUES (900008, 'Организатор Второй', 3, 'Инженерный', 'ИИ-31', '735008', '375291112255', 'org.second', NULL, 1, '2026-12-01T10:00:00Z', 'organizer');

INSERT INTO activity_stats (tg_id, attended, streak, volunteer, invited, featured)
VALUES (900001, 7, 3, 3, 1, NULL);

INSERT INTO events (id, title, description, location, starts_at, ends_at, capacity, status, created_by, created_at)
VALUES (12, 'Новогодний бал актива БРСМ', 'Праздничный вечер для лучших активистов первичных организаций университета. Танцы, конкурсы и поздравления Деда Мороза.', 'Актовый зал, корпус №1', strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+5 hours'), strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+8 hours'), 120, 'published', 900002, CURRENT_TIMESTAMP);
INSERT INTO events (id, title, description, location, starts_at, ends_at, capacity, status, created_by, created_at)
VALUES (13, 'Школа актива: лидерство и команда', 'Тренинги, работа в командах и встреча с кураторами направлений.', 'Коворкинг, 2 этаж', strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+1 day', '+3 hours'), NULL, 1, 'published', 900002, CURRENT_TIMESTAMP);
INSERT INTO events (id, title, description, location, starts_at, ends_at, capacity, status, created_by, created_at)
VALUES (14, 'Экологическая акция «Чистый кампус»', 'Субботник на территории университета и посадка новых деревьев.', 'Сбор у главного корпуса', strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+4 days'), strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+4 days', '+2 hours'), NULL, 'published', 900002, CURRENT_TIMESTAMP);
INSERT INTO events (id, title, description, location, starts_at, ends_at, capacity, status, created_by, created_at)
VALUES (15, 'Открытый диалог с куратором БРСМ', 'Встреча активистов с руководством.', 'Зал заседаний, 3 этаж', strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+2 days'), NULL, 50, 'cancelled', 900002, CURRENT_TIMESTAMP);
INSERT INTO events (id, title, description, location, starts_at, ends_at, capacity, status, created_by, created_at)
VALUES (16, 'Прошедшее мероприятие', 'Уже прошло.', 'Главный корпус', strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-2 days'), NULL, NULL, 'published', 900002, CURRENT_TIMESTAMP);
INSERT INTO events (id, title, description, location, starts_at, ends_at, capacity, status, created_by, created_at)
VALUES (17, 'IT-хакатон «Молодёжь и цифра»', 'Командная разработка мини-приложения за 24 часа.', 'IT-лаборатория', strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+10 days'), strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+11 days'), 40, 'published', 900002, CURRENT_TIMESTAMP);
INSERT INTO events (id, title, description, location, starts_at, ends_at, capacity, status, created_by, created_at)
VALUES (18, 'Встреча с куратором БРСМ', 'Планы на семестр, идеи и вопросы.', 'Зал заседаний, 3 этаж', strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+15 days'), NULL, NULL, 'published', 900002, CURRENT_TIMESTAMP);
INSERT INTO event_signups (event_id, tg_id, created_at) VALUES (14, 900001, CURRENT_TIMESTAMP);
INSERT INTO event_signups (event_id, tg_id, created_at) VALUES (17, 900006, CURRENT_TIMESTAMP);

UPDATE events SET kind = 'volunteer' WHERE id = 14;
INSERT INTO events (id, title, description, location, starts_at, ends_at, capacity, kind, status, created_by, created_at)
VALUES (19, 'Смена волонтёров', 'Активное мероприятие для проверки сканера.', 'Главный корпус', strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-30 minutes'), strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+2 hours'), 50, 'volunteer', 'published', 900008, CURRENT_TIMESTAMP);
INSERT INTO event_signups (event_id, tg_id, created_at) VALUES (19, 900001, CURRENT_TIMESTAMP);
