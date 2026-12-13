# Acadexa – Smart College Management & Student Portal

A full-stack college management starter project.

## Stack
- Frontend: React + Vite + React Router + Axios
- Backend: Node.js + Express + MongoDB + Mongoose
- Authentication: JWT + bcrypt
- Excel import: xlsx
- Role-based access: ADMIN / FACULTY / STUDENT

## Sections seeded
- BCA: 5 subjects + 5 faculty
- MBA: 5 subjects + 5 faculty
- BSC: 5 subjects + 5 faculty

## Main features
- Separate Admin, Faculty and Student dashboards
- One shared sign-in page routes users to the correct portal based on their account email
- Faculty dashboard overview with assigned subjects, student totals, attendance metrics, and today's lectures
- Faculty sees only assigned section/subject
- Today's lecture list
- Date-wise, subject-wise attendance
- Student attendance table: Date + 5 subjects in one row
- Admin section-wise attendance and result percentages, with confirmed
  attendance clearing by section, year, semester, and subject
- Faculty attendance saves require explicit confirmation before submission
- Admin notifications broadcast to all students or a selected section
- Admin-managed subjects assigned by section, semester, and faculty
- Admin-created faculty and student accounts with secure password hashing
- Student login email OTP sent to the admin-registered address
- Section-wise admin timetable builder with class-conflict checks
- Excel student import
- Excel marks import
- Notices
- Admin uploads event announcements and exam timetables as PDFs or images,
  targeted by section, faculty assignment, year and semester; students can
  preview and download matching documents from their portal.
- Student and faculty profile pages with account and academic/teaching overviews.
- Secure password hashing and JWT authentication
- Role-protected APIs
- Audit-ready structure

## 1. Backend setup

```bash
cd backend
npm install
```

Create `backend/.env` from `backend/.env.example` before starting the API:

```env
PORT=5003
MONGO_URI=mongodb://127.0.0.1:27017/acadexa
JWT_SECRET=change_this_to_a_long_random_secret
CLIENT_URL=http://localhost:5173
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-gmail-address@gmail.com
SMTP_PASS=your-google-app-password
SMTP_FROM=Acadexa <your-gmail-address@gmail.com>
```

Set `JWT_SECRET` to a long, random value and configure SMTP credentials before
use. For Gmail, use a Google App Password as `SMTP_PASS` (not your Gmail account
password). Student login and password reset require email delivery to be
configured; faculty and admin login continue to use email and password only.
Student login and password reset codes are sent only to the email on an active
student account created by an admin, expire after 10 minutes, and are limited
to five verification attempts. Keep SMTP credentials in `backend/.env`; do not
commit them. Then:

```bash
npm run seed
npm run dev
```

Default seeded accounts:

Admin:
- Email: admin@acadexa.local
- Password: Admin@12345

Faculty:
- Email: faculty.bca@acadexa.local
- Password: Faculty@12345

Student:
- Email: student.bca@acadexa.local
- Password: Student@12345

**Change these passwords before real use.**
The seed command adds the demo accounts and subjects without deleting existing users.

## Admin account and timetable management

Sign in as an admin and open **Users & Accounts** to create a faculty or student
login. Set the email and password there, then securely share those credentials
with the account owner. Passwords are stored as hashes; the application does
not email credentials automatically. Students sign in with their account email
and password, then verify a one-time code delivered to that same registered
email. Students can set or reset their password from the login screen or their
profile by verifying a one-time code sent to their registered email. Admins can
also set a new student password in the student edit form. Faculty and admins
continue to sign in with email and password.
Faculty and students appear in separate account lists. Student accounts are
grouped by BCA, MBA, and BSC, and admins can edit student details or permanently
delete an account. Deleting a student also deletes that student's attendance,
marks, and notifications. Faculty rows include edit and permanent-delete
actions. Deleting faculty removes their timetable classes and clears their
subject assignments while preserving student attendance history. Any existing
faculty session is invalidated on its next API request.

Open **Timetable** to select a section and add classes by day, subject, faculty,
time, and room. The weekly schedule is grouped into separate Monday–Saturday
day cards, with Sunday shown only when it has existing classes. Admins can edit
scheduled classes from their day card. Timetable entries use the faculty
assignment configured for their section and semester subject. The system
prevents overlapping classes within a section-semester or for a faculty member,
and the saved timetable appears in the matching students' portal.

Open **Subjects** to create, edit, and remove subject assignments by section
(BCA, MBA, or BSC) and semester (1–8). Assign each subject to an active faculty
member in its section. Subjects used by timetable, attendance, or result records
cannot be deleted, and their section or semester cannot be changed while those
records exist. The dashboard lists the configured subject and faculty
assignments.

Open **Events & Documents** to publish an event or exam timetable as a PDF,
JPEG, PNG, or WebP image (up to 10 MB). Choose a section, optional assigned
faculty, year, and semester to control which matching students can see and open
each file. Uploaded files are stored under `backend/uploads/documents` and are
served only through authenticated, audience-checked API routes. Students can
preview and download shared files from **Events & Timetables**; their dashboard
links to the document feed. Student and faculty profile shortcuts are available
in the top corner of their portal.

From the **Admin Dashboard**, use the notification bell or **Send notification**
button to compose an update for all students or only BCA, MBA, or BSC students.
Sent notifications appear in the recipient students' dashboard notification
feed.

## 2. Frontend setup

```bash
cd frontend
npm install
npm run dev
```

Open:
http://localhost:5173

## 3. MongoDB
Make sure MongoDB Server is installed and running. MongoDB Compass can be used to inspect the `acadexa` database.

The frontend defaults to `http://localhost:5003/api`. To use a different backend URL, set
`VITE_API_URL` in the frontend environment (for example, `http://localhost:5003/api`).

## Excel formats
Imports accept `.xlsx` files up to 5 MB.

### Student import
Columns:
`enrollmentNo, name, email, section, year, semester, stream, division, mobile`

### Marks import
Columns:
`enrollmentNo, examName, subjectCode, marks, maxMarks`

## Important production work before real college deployment
- Configure real Google OAuth / Google Workspace domain restriction.
- Use HTTPS.
- Use strong production secrets.
- Add refresh-token/session strategy.
- Add 2FA for admin.
- Add SMS/push notification provider if required.
- Configure MongoDB Atlas or secured server MongoDB.
- Add backups, audit logs and monitoring.
