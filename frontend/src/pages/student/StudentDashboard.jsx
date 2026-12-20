// Student home page combines profile, attendance, notices, notifications, and new event/timetable updates.
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api";
import Layout from "../../components/Layout";

// Loads student dashboard sections and keeps notification clearing on the server.
function StudentDashboard() {
  const [u, setU] = useState({}),
    [summary, setSummary] = useState([]),
    [notices, setNotices] = useState([]),
    [documents, setDocuments] = useState([]),
    [documentsError, setDocumentsError] = useState(""),
    [documentsLoading, setDocumentsLoading] = useState(true),
    [notifications, setNotifications] = useState([]),
    [notificationError, setNotificationError] = useState(""),
    [clearingNotifications, setClearingNotifications] = useState(false);
  useEffect(() => {
    api.get("/student/me").then((r) => setU(r.data));
    api.get("/student/attendance/summary").then((r) => setSummary(r.data));
    api.get("/student/notices").then((r) => setNotices(r.data));
    api
      .get("/student/documents")
      .then((r) => setDocuments(r.data))
      .catch((err) =>
        setDocumentsError(
          err.response?.data?.message ||
            "Unable to load events and timetables.",
        ),
      )
      .finally(() => setDocumentsLoading(false));
    api
      .get("/student/notifications")
      .then((r) => setNotifications(r.data))
      .catch((err) =>
        setNotificationError(
          err.response?.data?.message || "Unable to load notifications.",
        ),
      );
  }, []);

  // Marks notifications as read so they disappear here but remain on the notifications page.
  async function clearDashboardNotifications() {
    setNotificationError("");
    setClearingNotifications(true);
    try {
      await api.patch("/student/notifications/read-all");
      setNotifications((current) =>
        current.map((notification) => ({ ...notification, read: true })),
      );
    } catch (err) {
      setNotificationError(
        err.response?.data?.message ||
          "Unable to clear dashboard notifications.",
      );
    } finally {
      setClearingNotifications(false);
    }
  }

  const unreadNotifications = notifications.filter(
    (notification) => !notification.read,
  );
  const recentDocuments = documents
    .filter((document) =>
      ["EVENT", "EXAM_TIMETABLE"].includes(document.category),
    )
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 4);
  const newDocumentCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;

  return (
    <Layout title="Student Dashboard">
      <section className="hero">
        <div>
          <h1>Welcome, {u.name}</h1>
          <p>
            {u.enrollmentNo} · {u.section} · Semester {u.semester}
          </p>
        </div>
        <div className="bigstat">
          {summary.length
            ? Math.round(
                summary.reduce((a, x) => a + x.percentage, 0) / summary.length,
              )
            : 0}
          %<small>Average Attendance</small>
        </div>
      </section>
      <section className="panel">
        <div className="student-notification-heading">
          <h3>🔔 Notifications</h3>
          <div className="student-notification-actions">
            <Link to="/student/notifications">View all</Link>
            {unreadNotifications.length > 0 && (
              <button
                className="student-notification-clear"
                type="button"
                onClick={clearDashboardNotifications}
                disabled={clearingNotifications}
              >
                {clearingNotifications ? "Clearing..." : "Clear"}
              </button>
            )}
          </div>
        </div>
        {notificationError && (
          <div className="error" role="alert">
            {notificationError}
          </div>
        )}
        {unreadNotifications.length === 0 ? (
          <p className="muted">No notifications.</p>
        ) : (
          unreadNotifications.slice(0, 8).map((n) => (
            <div className="notice" key={n._id}>
              <b>{n.title}</b>
              <p>{n.message}</p>
              <small>{new Date(n.createdAt).toLocaleString()}</small>
            </div>
          ))
        )}
      </section>
      <section className="panel">
        <h3>Subject-wise Attendance</h3>
        <div className="subjectgrid">
          {summary.map((s) => (
            <div className="mini" key={s.code}>
              <strong>{s.subject}</strong>
              <span>{s.percentage}%</span>
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <h3>Notices</h3>
        {notices.map((n) => (
          <div className="notice" key={n._id}>
            <b>{n.title}</b>
            <p>{n.message}</p>
          </div>
        ))}
      </section>
      <section className="panel student-dashboard-updates">
        <div className="student-updates-heading">
          <div>
            <h3>Events & Timetable Updates</h3>
            <p className="muted">
              Latest events and exam timetables shared with you.
            </p>
          </div>
          <Link to="/student/documents">View all</Link>
        </div>
        {documentsError && (
          <div className="error" role="alert">
            {documentsError}
          </div>
        )}
        {documentsLoading ? (
          <p className="muted">Loading latest updates...</p>
        ) : recentDocuments.length ? (
          <div className="student-updates-list">
            {recentDocuments.map((document) => (
              <Link
                className="student-update-item"
                key={document._id}
                to="/student/documents"
              >
                <span className="student-update-icon" aria-hidden="true">
                  {document.category === "EVENT" ? "✦" : "▤"}
                </span>
                <span className="student-update-details">
                  <strong>{document.title}</strong>
                  <small>
                    {document.category.replace("_", " ")} ·{" "}
                    {new Date(document.createdAt).toLocaleDateString()}
                  </small>
                </span>
                {new Date(document.createdAt).getTime() >=
                  newDocumentCutoff && (
                  <span className="student-update-new">NEW</span>
                )}
                <span className="student-documents-arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted">
            No events or timetables yet. New updates will appear here.
          </p>
        )}
      </section>
    </Layout>
  );
}

export default StudentDashboard;
