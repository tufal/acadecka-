// Connects public, admin, faculty, and student URLs to role-guarded page components.
import React, { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { Login, Guard } from "./components/Auth";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminImport from "./pages/admin/AdminImport";
import AdminSubjects from "./pages/admin/AdminSubjects";
import AdminTimetable from "./pages/admin/AdminTimetable";
import AdminDocuments from "./pages/admin/AdminDocuments";
import FacultyDashboard from "./pages/faculty/FacultyDashboard";
import FacultyAttendance from "./pages/faculty/FacultyAttendance";
import FacultyAttendanceSummary from "./pages/faculty/FacultyAttendanceSummary";
import StudentDashboard from "./pages/student/StudentDashboard";
import StudentAttendance from "./pages/student/StudentAttendance";
import StudentNotifications from "./pages/student/StudentNotifications";
import StudentMarks from "./pages/student/StudentMarks";
import StudentTimetable from "./pages/student/StudentTimetable";
import StudentDocuments from "./pages/student/StudentDocuments";
import Profile from "./pages/Profile";

// Shows the public welcome page before users navigate to sign-in.
function Landing() {
  const [introVisible, setIntroVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setIntroVisible(false), 2200);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className="landing">
      {introVisible && (
        <div className="intro-screen" role="presentation" aria-label="Acadexa loading">
          <div className="intro-curtain intro-curtain-left" aria-hidden="true" />
          <div className="intro-curtain intro-curtain-right" aria-hidden="true" />
          <div className="intro-content" aria-hidden="true">
            <div className="intro-mark">A</div>
            <div className="intro-wordmark">Acadexa</div>
            <div className="intro-progress"><span /></div>
          </div>
        </div>
      )}
      <div className="landing-orbit landing-orbit-one" aria-hidden="true" />
      <div className="landing-orbit landing-orbit-two" aria-hidden="true" />
      <div className="landing-content">
        <div className="landing-mark" aria-hidden="true">
          A
        </div>
        <div className="brand landing-brand">Acadexa</div>
        <p className="landing-eyebrow">YOUR CAMPUS, CONNECTED</p>
        <h1>Everything you need for a smarter campus.</h1>
        <p className="landing-description">
          A simpler way for students, faculty, and administrators to stay
          connected with college life.
        </p>
        <Link className="landing-login" to="/login">
          Login <span aria-hidden="true">→</span>
        </Link>
        <p className="landing-footnote">One secure sign-in for your Acadexa account</p>
      </div>
    </main>
  );
}

// Registers public and role-protected URL routes and connects them to page components.
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/login/:role" element={<Navigate to="/login" replace />} />
      <Route
        path="/admin"
        element={
          <Guard role="ADMIN">
            <AdminDashboard />
          </Guard>
        }
      />
      <Route
        path="/admin/users"
        element={<Navigate to="/admin/students" replace />}
      />
      <Route
        path="/admin/faculty"
        element={
          <Guard role="ADMIN">
            <AdminUsers accountType="FACULTY" />
          </Guard>
        }
      />
      <Route
        path="/admin/students"
        element={
          <Guard role="ADMIN">
            <AdminUsers accountType="STUDENT" />
          </Guard>
        }
      />
      <Route
        path="/admin/subjects"
        element={
          <Guard role="ADMIN">
            <AdminSubjects />
          </Guard>
        }
      />
      <Route
        path="/admin/import"
        element={
          <Guard role="ADMIN">
            <AdminImport />
          </Guard>
        }
      />
      <Route
        path="/admin/timetable"
        element={
          <Guard role="ADMIN">
            <AdminTimetable />
          </Guard>
        }
      />
      <Route
        path="/admin/documents"
        element={
          <Guard role="ADMIN">
            <AdminDocuments />
          </Guard>
        }
      />
      <Route
        path="/admin/attendance"
        element={
          <Guard role="ADMIN">
            <AdminDashboard />
          </Guard>
        }
      />
      <Route
        path="/faculty"
        element={
          <Guard role="FACULTY">
            <FacultyDashboard />
          </Guard>
        }
      />
      <Route
        path="/faculty/attendance"
        element={
          <Guard role="FACULTY">
            <FacultyAttendance />
          </Guard>
        }
      />
      <Route
        path="/faculty/attendance-summary"
        element={
          <Guard role="FACULTY">
            <FacultyAttendanceSummary />
          </Guard>
        }
      />
      <Route
        path="/faculty/profile"
        element={
          <Guard role="FACULTY">
            <Profile />
          </Guard>
        }
      />
      <Route
        path="/student"
        element={
          <Guard role="STUDENT">
            <StudentDashboard />
          </Guard>
        }
      />
      <Route
        path="/student/attendance"
        element={
          <Guard role="STUDENT">
            <StudentAttendance />
          </Guard>
        }
      />
      <Route
        path="/student/notifications"
        element={
          <Guard role="STUDENT">
            <StudentNotifications />
          </Guard>
        }
      />
      <Route
        path="/student/marks"
        element={
          <Guard role="STUDENT">
            <StudentMarks />
          </Guard>
        }
      />
      <Route
        path="/student/timetable"
        element={
          <Guard role="STUDENT">
            <StudentTimetable />
          </Guard>
        }
      />
      <Route
        path="/student/documents"
        element={
          <Guard role="STUDENT">
            <StudentDocuments />
          </Guard>
        }
      />
      <Route
        path="/student/profile"
        element={
          <Guard role="STUDENT">
            <Profile />
          </Guard>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
