// Admin landing page for campus overview and administrative actions backed by /api/admin endpoints.
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api";
import Layout from "../../components/Layout";
import { getStoredUser } from "../../components/Auth";

const audienceOptions = [
  { value: "ALL", label: "All students" },
  { value: "BCA", label: "BCA section" },
  { value: "MBA", label: "MBA section" },
  { value: "BSC", label: "BSC section" },
];

// Renders campus metrics, attendance/results summaries, and notification publishing controls.
function AdminDashboard() {
  const [stats, setStats] = useState({});
  const [summary, setSummary] = useState([]);
  const [results, setResults] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [attendanceFilters, setAttendanceFilters] = useState({
    section: "ALL",
    year: "ALL",
    semester: "ALL",
    subject: "ALL",
  });
  const [clearingAttendance, setClearingAttendance] = useState(false);
  const [attendanceClearError, setAttendanceClearError] = useState("");
  const [attendanceClearStatus, setAttendanceClearStatus] = useState("");
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notification, setNotification] = useState({
    title: "",
    message: "",
    audience: "ALL",
  });
  const [notificationError, setNotificationError] = useState("");
  const [notificationStatus, setNotificationStatus] = useState("");
  const [dashboardError, setDashboardError] = useState("");
  const [sending, setSending] = useState(false);

  // Loads admin metrics, filtered attendance, result summaries, and subject options together.
  async function loadDashboard(filters = attendanceFilters) {
    const [statsResponse, attendanceResponse, resultsResponse, subjectResponse] =
      await Promise.all([
        api.get("/admin/stats"),
        api.get("/admin/attendance/summary", { params: filters }),
        api.get("/admin/results/summary"),
        api.get("/admin/subjects"),
      ]);
    setStats(statsResponse.data);
    setSummary(attendanceResponse.data);
    setResults(resultsResponse.data);
    setSubjects(subjectResponse.data);
    setDashboardError("");
  }

  useEffect(() => {
    loadDashboard(attendanceFilters).catch((error) => {
      setDashboardError(
        error.response?.data?.message || "Unable to load dashboard data.",
      );
    });
  }, [
    attendanceFilters.section,
    attendanceFilters.year,
    attendanceFilters.semester,
    attendanceFilters.subject,
  ]);

  const admin = getStoredUser();
  const sectionFilterOptions = ["ALL", "BCA", "MBA", "BSC"];
  const yearFilterOptions = ["ALL", 1, 2, 3, 4];
  const semesterFilterOptions = ["ALL", 1, 2, 3, 4, 5, 6, 7, 8];
  const attendanceSubjectOptions = subjects.filter(
    (subject) =>
      (attendanceFilters.section === "ALL" ||
        subject.section === attendanceFilters.section) &&
      (attendanceFilters.semester === "ALL" ||
        Number(subject.semester || 1) === Number(attendanceFilters.semester)),
  );
  const selectedAttendanceSubject = attendanceSubjectOptions.find(
    (subject) => subject._id === attendanceFilters.subject,
  );
  const averageAttendance = summary.length
    ? Math.round(
        summary.reduce((total, section) => total + section.percentage, 0) /
          summary.length,
      )
    : 0;
  const averageResults = results.length
    ? Math.round(
        results.reduce(
          (total, section) => total + section.averagePercentage,
          0,
        ) / results.length,
      )
    : 0;

  // Keeps the admin notification form state in sync with its inputs.
  function updateNotification(event) {
    setNotification((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
    setNotificationError("");
    setNotificationStatus("");
  }

  // Sends a campus notification to the selected student audience.
  async function sendNotification(event) {
    event.preventDefault();
    setNotificationError("");
    setNotificationStatus("");
    setSending(true);
    try {
      const response = await api.post("/admin/notifications", notification);
      setNotificationStatus(
        `Notification sent to ${response.data.recipientCount} student${
          response.data.recipientCount === 1 ? "" : "s"
        }.`,
      );
      setNotification({ title: "", message: "", audience: "ALL" });
    } catch (error) {
      setNotificationError(
        error.response?.data?.message || "Unable to send the notification.",
      );
    } finally {
      setSending(false);
    }
  }

  // Opens or closes the notification composer in the dashboard header.
  function toggleNotifications() {
    setNotificationOpen((isOpen) => !isOpen);
    setNotificationError("");
  }

  // Updates attendance filters and aligns section/semester when a subject is selected.
  function updateAttendanceFilters(event) {
    const { name, value } = event.target;
    if (name === "subject" && value !== "ALL") {
      const subject = subjects.find((item) => item._id === value);
      if (!subject) return;
      setAttendanceFilters((current) => ({
        ...current,
        section: subject.section,
        semester: subject.semester || 1,
        subject: value,
      }));
    } else {
      setAttendanceFilters((current) => ({
        ...current,
        [name]: value,
        ...(name === "section" || name === "semester"
          ? { subject: "ALL" }
          : {}),
      }));
    }
    setAttendanceClearError("");
    setAttendanceClearStatus("");
  }

  // Confirms and requests permanent deletion of attendance matching the selected filters.
  async function clearAttendance() {
    const section = attendanceFilters.section === "ALL"
      ? "all sections"
      : attendanceFilters.section;
    const year = attendanceFilters.year === "ALL"
      ? "all years"
      : `Year ${attendanceFilters.year}`;
    const semester = attendanceFilters.semester === "ALL"
      ? "all semesters"
      : `Semester ${attendanceFilters.semester}`;
    const subject = selectedAttendanceSubject
      ? `${selectedAttendanceSubject.name} (${selectedAttendanceSubject.code})`
      : "all subjects";
    const confirmed = window.confirm(
      `Permanently delete attendance records for ${section}, ${year}, ${semester}, ${subject}?\n\nThis action cannot be undone.`,
    );
    if (!confirmed) return;

    setAttendanceClearError("");
    setAttendanceClearStatus("");
    setClearingAttendance(true);
    try {
      const response = await api.delete("/admin/attendance", {
        data: attendanceFilters,
      });
      setAttendanceClearStatus(
        `${response.data.message}. ${response.data.deletedCount} attendance record${
          response.data.deletedCount === 1 ? "" : "s"
        } deleted.`,
      );
      try {
        await loadDashboard(attendanceFilters);
      } catch (error) {
        setDashboardError(
          error.response?.data?.message ||
            "Attendance was cleared, but dashboard data could not be refreshed.",
        );
      }
    } catch (error) {
      setAttendanceClearError(
        error.response?.data?.message || "Unable to clear attendance.",
      );
    } finally {
      setClearingAttendance(false);
    }
  }

  const attendanceTotal = summary.reduce(
    (total, item) => total + (item.totalRecords || 0),
    0,
  );
  const attendancePresent = summary.reduce(
    (total, item) => total + (item.present || 0),
    0,
  );
  const attendanceCoverage = attendanceTotal
    ? Math.round((attendancePresent / attendanceTotal) * 100)
    : 0;

  return (
    <Layout
      title="Admin Dashboard"
      notificationAction={toggleNotifications}
      notificationLabel={
        notificationOpen ? "Close notification form" : "Send a notification"
      }
    >
      <section className="admin-welcome">
        <div>
          <span className="admin-welcome-eyebrow">CAMPUS OVERVIEW</span>
          <h1>Good to see you, {admin?.name || "Admin"}</h1>
          <p>Here is what is happening across your campus today.</p>
        </div>
        <button
          type="button"
          className="primary admin-notify-button"
          onClick={toggleNotifications}
        >
          <span aria-hidden="true">✦</span> Send notification
        </button>
        <div className="admin-welcome-orb" aria-hidden="true" />
      </section>
      <section className="admin-flow-visual" aria-label="Campus workflow overview">
        <div className="admin-flow-box">
          <span className="admin-flow-icon">♙</span>
          <strong>Student data</strong>
          <small>Profiles, attendance and marks</small>
        </div>
        <div className="admin-flow-connector" aria-hidden="true">
          <svg viewBox="0 0 260 120" preserveAspectRatio="none">
            <defs>
              <linearGradient id="flow-line-gradient" x1="0%" x2="100%" y1="0%" y2="0%">
                <stop offset="0%" stopColor="#a5b4fc" />
                <stop offset="50%" stopColor="#818cf8" />
                <stop offset="100%" stopColor="#c084fc" />
              </linearGradient>
            </defs>
            <path
              className="flow-line-glow"
              d="M 0 60 C 45 60, 50 22, 90 22 S 145 96, 175 96 S 220 60, 260 60"
            />
            <path
              className="flow-line"
              d="M 0 60 C 45 60, 50 22, 90 22 S 145 96, 175 96 S 220 60, 260 60"
            />
          </svg>
        </div>
        <div className="admin-flow-box admin-flow-box-alt">
          <span className="admin-flow-icon admin-flow-icon-alt">▦</span>
          <strong>Academic actions</strong>
          <small>Subjects, imports and scheduling</small>
        </div>
      </section>
      {dashboardError && (
        <div className="error dashboard-error" role="alert">
          {dashboardError}
        </div>
      )}
      {notificationOpen && (
        <section className="panel notification-composer" id="notifications">
          <div className="panel-heading">
            <div>
              <h3>Send a notification</h3>
              <p>Share an update with all students or one section.</p>
            </div>
            <button
              className="notification-close"
              type="button"
              onClick={toggleNotifications}
              aria-label="Close notification form"
            >
              ×
            </button>
          </div>
          {notificationError && (
            <div className="error" role="alert">
              {notificationError}
            </div>
          )}
          {notificationStatus && (
            <div className="success-message" role="status">
              {notificationStatus}
            </div>
          )}
          <form className="notification-form" onSubmit={sendNotification}>
            <label>
              Send to
              <select
                name="audience"
                value={notification.audience}
                onChange={updateNotification}
              >
                {audienceOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Notification title
              <input
                name="title"
                value={notification.title}
                onChange={updateNotification}
                maxLength={120}
                placeholder="e.g. Examination timetable published"
                required
              />
            </label>
            <label>
              Message
              <textarea
                name="message"
                value={notification.message}
                onChange={updateNotification}
                maxLength={2000}
                rows={4}
                placeholder="Write the update you want students to see..."
                required
              />
            </label>
            <button className="primary" type="submit" disabled={sending}>
              {sending ? "Sending..." : "Send notification"}
            </button>
          </form>
        </section>
      )}
      <div className="cards admin-stat-cards">
        {Object.entries({
          Students: stats.students,
          Faculty: stats.faculty,
          Subjects: subjects.length,
          "Attendance Records": stats.attendanceRecords,
          "Marks Records": stats.markRecords,
          "Avg. Attendance": `${averageAttendance}%`,
          "Avg. Results": `${averageResults}%`,
        }).map(([label, value], index) => (
          <div
            className={`card admin-stat-card admin-stat-card-${index + 1}`}
            key={label}
          >
            <span className="admin-stat-icon" aria-hidden="true">
              {["♙", "♧", "▦", "◷", "▤", "◉", "✦"][index]}
            </span>
            <span>{label}</span>
            <strong>{value ?? 0}</strong>
            <small>
              {index < 2
                ? "Active accounts"
                : index === 2
                  ? "Configured courses"
                  : index < 5
                  ? "Academic records"
                  : "Across sections"}
            </small>
          </div>
        ))}
      </div>
      <section className="admin-quick-links">
        <Link className="admin-quick-link" to="/admin/students">
          <span className="admin-quick-icon">♙</span>
          <span>
            <strong>Manage accounts</strong>
            <small>Students and faculty</small>
          </span>
          <span className="admin-quick-arrow">→</span>
        </Link>
        <Link className="admin-quick-link" to="/admin/subjects">
          <span className="admin-quick-icon">▦</span>
          <span>
            <strong>Manage subjects</strong>
            <small>Sections, semesters and faculty</small>
          </span>
          <span className="admin-quick-arrow">→</span>
        </Link>
        <Link className="admin-quick-link" to="/admin/timetable">
          <span className="admin-quick-icon">▦</span>
          <span>
            <strong>Class timetable</strong>
            <small>Manage campus schedule</small>
          </span>
          <span className="admin-quick-arrow">→</span>
        </Link>
        <Link className="admin-quick-link" to="/admin/documents">
          <span className="admin-quick-icon">▤</span>
          <span>
            <strong>Events & documents</strong>
            <small>Publish PDFs and images by student cohort</small>
          </span>
          <span className="admin-quick-arrow">→</span>
        </Link>
        <Link className="admin-quick-link" to="/admin/import">
          <span className="admin-quick-icon">↥</span>
          <span>
            <strong>Import records</strong>
            <small>Upload Excel data</small>
          </span>
          <span className="admin-quick-arrow">→</span>
        </Link>
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>Subject & faculty assignments</h3>
            <p>Subjects configured by section and semester.</p>
          </div>
          <Link className="ghost" to="/admin/subjects">Manage subjects</Link>
        </div>
        {subjects.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Section</th>
                  <th>Semester</th>
                  <th>Subject</th>
                  <th>Code</th>
                  <th>Faculty</th>
                </tr>
              </thead>
              <tbody>
                {subjects.map((subject) => (
                  <tr key={subject._id}>
                    <td>{subject.section}</td>
                    <td>{subject.semester || 1}</td>
                    <td>{subject.name}</td>
                    <td>{subject.code}</td>
                    <td>{subject.facultyId?.name || "Not assigned"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">
            No subjects configured yet. Use Manage subjects to get started.
          </p>
        )}
      </section>
      <section className="panel attendance-dashboard-panel">
        <div className="panel-heading attendance-panel-heading">
          <div>
            <p className="attendance-eyebrow">ATTENDANCE</p>
            <h3>Year & semester coverage</h3>
            <p>Monitor classroom participation by section, year and semester.</p>
          </div>
        </div>
        <div className="attendance-dashboard-filters">
          <label className="attendance-filter">
            <span>Section</span>
            <select
              name="section"
              value={attendanceFilters.section}
              onChange={updateAttendanceFilters}
              disabled={clearingAttendance}
            >
              {sectionFilterOptions.map((option) => (
                <option key={option} value={option}>
                  {option === "ALL" ? "All sections" : option}
                </option>
              ))}
            </select>
          </label>
          <label className="attendance-filter">
            <span>Year</span>
            <select
              name="year"
              value={attendanceFilters.year}
              onChange={updateAttendanceFilters}
              disabled={clearingAttendance}
            >
              {yearFilterOptions.map((option) => (
                <option key={option === "ALL" ? "ALL" : `year-${option}`} value={option}>
                  {option === "ALL" ? "All years" : `Year ${option}`}
                </option>
              ))}
            </select>
          </label>
          <label className="attendance-filter">
            <span>Semester</span>
            <select
              name="semester"
              value={attendanceFilters.semester}
              onChange={updateAttendanceFilters}
              disabled={clearingAttendance}
            >
              {semesterFilterOptions.map((option) => (
                <option key={option === "ALL" ? "ALL" : `semester-${option}`} value={option}>
                  {option === "ALL" ? "All semesters" : `Semester ${option}`}
                </option>
              ))}
            </select>
          </label>
          <label className="attendance-filter">
            <span>Subject</span>
            <select
              name="subject"
              value={attendanceFilters.subject}
              onChange={updateAttendanceFilters}
              disabled={clearingAttendance}
            >
              <option value="ALL">All subjects</option>
              {attendanceSubjectOptions.map((subject) => (
                <option key={subject._id} value={subject._id}>
                  {subject.code} · {subject.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="attendance-clear-actions">
          <button
            className="danger attendance-clear-button"
            type="button"
            onClick={clearAttendance}
            disabled={clearingAttendance}
          >
            {clearingAttendance ? "Clearing attendance..." : "All clear"}
          </button>
          {attendanceClearStatus && (
            <p className="attendance-clear-status" role="status">
              {attendanceClearStatus}
            </p>
          )}
          {attendanceClearError && (
            <p className="error attendance-clear-status" role="alert">
              {attendanceClearError}
            </p>
          )}
        </div>
        <div className="attendance-metric-grid">
          <div className="attendance-metric-card attendance-metric-highlight">
            <span className="attendance-metric-label">Attendance</span>
            <strong>{attendanceCoverage}%</strong>
            <small>{attendancePresent} present / {attendanceTotal} marked</small>
          </div>
          <div className="attendance-metric-card">
            <span className="attendance-metric-label">Students</span>
            <strong>{summary.reduce((total, item) => total + (item.students || 0), 0)}</strong>
            <small>In filtered view</small>
          </div>
          <div className="attendance-metric-card">
            <span className="attendance-metric-label">Records</span>
            <strong>{attendanceTotal}</strong>
            <small>Total attendance entries</small>
          </div>
          <div className="attendance-metric-card">
            <span className="attendance-metric-label">Average</span>
            <strong>{averageAttendance}%</strong>
            <small>Campus-wide snapshot</small>
          </div>
        </div>
        {summary.length ? (
          <div className="table-scroll">
            <table className="attendance-table">
              <thead>
                <tr>
                  <th>Section</th>
                  <th>Year</th>
                  <th>Semester</th>
                  <th>Students</th>
                  <th>Records</th>
                  <th>Present</th>
                  <th>Absent</th>
                  <th>Present %</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((x) => (
                  <tr key={`${x.section}-${x.year ?? "all"}-${x.semester ?? 1}`}>
                    <td>{x.section}</td>
                    <td>{x.year === "All" || x.year === null ? "All" : `Year ${x.year}`}</td>
                    <td>{x.semester || 1}</td>
                    <td>{x.students}</td>
                    <td>{x.totalRecords}</td>
                    <td>
                      <span className="attendance-pill attendance-pill-present">{x.present}</span>
                    </td>
                    <td>
                      <span className="attendance-pill attendance-pill-absent">
                        {Math.max((x.totalRecords || 0) - (x.present || 0), 0)}
                      </span>
                    </td>
                    <td>{x.percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">
            No attendance is available for the selected filters.
          </p>
        )}
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>Section-wise Result Summary</h3>
            <p>Uploaded student results and average performance.</p>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>Section</th>
              <th>Students</th>
              <th>Results Uploaded</th>
              <th>Average %</th>
            </tr>
          </thead>
          <tbody>
            {results.map((x) => (
              <tr key={x.section}>
                <td>{x.section}</td>
                <td>{x.students}</td>
                <td>{x.studentsWithResults}</td>
                <td>{x.averagePercentage}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </Layout>
  );
}

export default AdminDashboard;
