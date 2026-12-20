// Faculty overview page; displays assigned teaching groups and attendance data from faculty API endpoints.
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api";
import Layout from "../../components/Layout";
import { getStoredUser } from "../../components/Auth";

// Loads and displays faculty-specific profile, schedule, and attendance overview data.
function FacultyDashboard() {
  const [overview, setOverview] = useState({
    subjects: [],
    today: [],
    students: 0,
    attendance: { total: 0, present: 0, absent: 0, percentage: 0 },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const faculty = getStoredUser();

  useEffect(() => {
    api
      .get("/faculty/overview")
      .then((response) => setOverview(response.data))
      .catch((err) =>
        setError(
          err.response?.data?.message ||
            "Unable to load your faculty dashboard.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  const cards = [
    {
      label: "My Subjects",
      value: overview.subjects.length,
      detail: "Assigned courses",
      icon: "▦",
      style: "faculty-metric-indigo",
    },
    {
      label: "My Students",
      value: overview.students,
      detail: "Across assigned semesters",
      icon: "♙",
      style: "faculty-metric-violet",
    },
    {
      label: "Attendance Marked",
      value: overview.attendance.total,
      detail: `${overview.attendance.present} present · ${overview.attendance.absent} absent`,
      icon: "✓",
      style: "faculty-metric-green",
    },
    {
      label: "Attendance Rate",
      value: `${overview.attendance.percentage}%`,
      detail: "Across recorded attendance",
      icon: "◷",
      style: "faculty-metric-orange",
    },
  ];

  return (
    <Layout title="Faculty Dashboard">
      <section className="faculty-welcome">
        <div className="faculty-welcome-content">
          <span className="faculty-welcome-eyebrow">FACULTY OVERVIEW</span>
          <h1>Welcome back, {faculty?.name || "Faculty"}</h1>
          <p>
            Your subjects, students and attendance activity — all in one place.
          </p>
          <Link className="faculty-welcome-action" to="/faculty/attendance">
            Take attendance <span aria-hidden="true">→</span>
          </Link>
          <Link
            className="faculty-welcome-action faculty-summary-shortcut"
            to="/faculty/attendance-summary"
          >
            Daily attendance summary <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="faculty-welcome-art" aria-hidden="true">
          <span>F</span>
        </div>
      </section>

      {error && <div className="error faculty-dashboard-error" role="alert">{error}</div>}

      <div className="faculty-metrics">
        {cards.map((card, index) => (
          <article
            className={`faculty-metric-card ${card.style}`}
            key={card.label}
            style={{ "--metric-index": index }}
          >
            <div className="faculty-metric-top">
              <span className="faculty-metric-icon" aria-hidden="true">
                {card.icon}
              </span>
              <span className="faculty-metric-label">{card.label}</span>
            </div>
            <strong className="faculty-metric-value">
              {loading ? "—" : card.value}
            </strong>
            <small>{loading ? "Loading..." : card.detail}</small>
          </article>
        ))}
      </div>

      <section className="panel faculty-today-panel">
        <div className="panel-heading">
          <div>
            <h3>Today's Lectures</h3>
            <p>Your scheduled classes for today.</p>
          </div>
          <span className="secure-label">{overview.today.length} lectures</span>
        </div>
        {loading ? (
          <p className="muted">Loading today's schedule...</p>
        ) : overview.today.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Section</th>
                  <th>Semester</th>
                  <th>Subject</th>
                  <th>Room</th>
                </tr>
              </thead>
              <tbody>
                {overview.today.map((lecture) => (
                  <tr key={lecture._id}>
                    <td>
                      <span className="faculty-time-chip">
                        {lecture.startTime} – {lecture.endTime}
                      </span>
                    </td>
                    <td>{lecture.section}</td>
                    <td>{lecture.semester || lecture.subjectId?.semester || 1}</td>
                    <td>
                      <strong>{lecture.subjectId?.name || "Subject"}</strong>
                      <small className="faculty-subject-code">
                        {lecture.subjectId?.code}
                      </small>
                    </td>
                    <td>{lecture.room || "Not assigned"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="faculty-empty-state">
            <span aria-hidden="true">◷</span>
            <strong>No lectures scheduled today</strong>
            <p>Your assigned classes will appear here when scheduled.</p>
          </div>
        )}
      </section>

      <section className="panel faculty-subject-panel">
        <div className="panel-heading">
          <div>
            <h3>Assigned Subjects</h3>
            <p>Courses and student groups assigned to you.</p>
          </div>
          <Link className="ghost" to="/faculty/attendance">
            Open attendance
          </Link>
        </div>
        {loading ? (
          <p className="muted">Loading assigned subjects...</p>
        ) : overview.subjects.length ? (
          <div className="faculty-subject-grid">
            {overview.subjects.map((subject) => (
              <article className="faculty-subject-card" key={subject._id}>
                <div className="faculty-subject-card-top">
                  <span className="faculty-subject-badge">{subject.section}</span>
                  <span className="faculty-subject-semester">
                    Semester {subject.semester || 1}
                  </span>
                </div>
                <h4>{subject.name}</h4>
                <p>{subject.code}</p>
                <Link
                  to="/faculty/attendance"
                  className="faculty-subject-action"
                >
                  Mark attendance <span aria-hidden="true">→</span>
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <div className="faculty-empty-state">
            <span aria-hidden="true">▦</span>
            <strong>No subjects assigned yet</strong>
            <p>Ask the administrator to assign subjects to your account.</p>
          </div>
        )}
      </section>
    </Layout>
  );
}

export default FacultyDashboard;
