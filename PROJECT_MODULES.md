# Acadexa Modules

## Admin
Dashboard, faculty/student account creation with login credentials, faculty account editing and permanent deletion, user directory, section-wise timetable management, attendance summary, marks/Excel import, notices.

## Faculty
Login, assigned subjects, assigned section, today's lecture context, attendance taking, attendance history.

## Student
Login, dashboard, date-wise subject attendance, subject percentages, results, notices.

## Sections
BCA / MBA / BSC, each seeded with 5 subjects and 5 faculty accounts.

## Attendance model
One record = one student + one subject + one date/lecture. This supports date-wise rows and subject-wise percentages.

## Notifications
The database structure is ready for persistent notifications. A production push service can be connected later; attendance alerts should be saved server-side so a student sees them after logging in later.

## Production hardening
Google Workspace OAuth, HTTPS, admin 2FA, refresh sessions, stricter CORS, audit logs, backups, CSRF strategy if cookie auth is introduced, file type/size validation, malware scanning for uploaded files, and real deployment secrets.
