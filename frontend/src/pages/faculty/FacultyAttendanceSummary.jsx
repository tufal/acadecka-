// Shows the signed-in faculty member's daily attendance totals and per-lecture section breakdown.
import React, { useEffect, useState } from "react";
import api from "../../api";
import Layout from "../../components/Layout";

// Builds a local calendar date string for the report date input.
function localDate() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

// Loads the chosen day's saved attendance and presents its totals by section and lecture.
function FacultyAttendanceSummary() {
  const [date, setDate] = useState(localDate);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    api
      .get(`/faculty/attendance/daily/${date}`)
      .then((response) => {
        if (!cancelled) setSummary(response.data);
      })
      .catch((err) => {
        if (!cancelled) {
          setSummary(null);
          setError(
            err.response?.data?.message ||
              "Unable to load the daily attendance report.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [date]);

  const cards = [
    { label: "Sections", value: summary?.sections ?? 0, icon: "▦" },
    { label: "Lectures taken", value: summary?.totalLectures ?? 0, icon: "◷" },
    { label: "Present", value: summary?.present ?? 0, icon: "✓" },
    { label: "Absent", value: summary?.absent ?? 0, icon: "×" },
  ];

  return (
    <Layout title="Daily Attendance Summary">
      <section className="panel faculty-daily-summary-filter">
        <div>
          <h3>Attendance for a day</h3>
          <p className="muted">
            Choose a date to see the sections and lectures where you recorded
            attendance.
          </p>
        </div>
        <label>
          Attendance date
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
      </section>

      {error && <div className="error" role="alert">{error}</div>}

      <section className="faculty-daily-summary-cards" aria-label="Daily totals">
        {cards.map((card) => (
          <article className="faculty-daily-summary-card" key={card.label}>
            <span aria-hidden="true">{card.icon}</span>
            <div>
              <small>{card.label}</small>
              <strong>{loading ? "—" : card.value}</strong>
            </div>
          </article>
        ))}
      </section>

      <section className="panel faculty-daily-summary-panel">
        <div className="panel-heading">
          <div>
            <h3>Section and lecture details</h3>
            <p className="muted">
              {summary?.total ?? 0} student attendance records on {date}
            </p>
          </div>
        </div>
        {loading ? (
          <p className="muted">Loading daily attendance...</p>
        ) : summary?.lectures.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Section</th>
                  <th>Semester</th>
                  <th>Time</th>
                  <th>Subject</th>
                  <th>Total students</th>
                  <th>Present</th>
                  <th>Absent</th>
                </tr>
              </thead>
              <tbody>
                {summary.lectures.map((lecture) => (
                  <tr
                    key={
                      lecture.timetableId ||
                      `${lecture.section}-${lecture.subjectCode}-${lecture.time}`
                    }
                  >
                    <td><strong>{lecture.section || "—"}</strong></td>
                    <td>{lecture.semester}</td>
                    <td>{lecture.time}</td>
                    <td>
                      <strong>{lecture.subject}</strong>
                      {lecture.subjectCode && (
                        <small className="faculty-subject-code">
                          {lecture.subjectCode}
                        </small>
                      )}
                    </td>
                    <td>{lecture.total}</td>
                    <td>
                      <span className="attendance-status attendance-status-present">
                        {lecture.present}
                      </span>
                    </td>
                    <td>
                      <span className="attendance-status attendance-status-absent">
                        {lecture.absent}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          !error && (
            <div className="faculty-empty-state">
              <span aria-hidden="true">◷</span>
              <strong>No attendance recorded for this date</strong>
              <p>Lectures marked as holidays are not included in this report.</p>
            </div>
          )
        )}
      </section>
    </Layout>
  );
}

export default FacultyAttendanceSummary;
