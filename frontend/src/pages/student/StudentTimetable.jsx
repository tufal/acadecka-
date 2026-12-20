// Displays the student's weekly class schedule retrieved from the student timetable API.
import React, { useEffect, useState } from "react";
import api from "../../api";
import Layout from "../../components/Layout";

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Loads and groups the signed-in student's weekly classes from the timetable API.
function StudentTimetable() {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/student/timetable")
      .then((response) => setRows(response.data))
      .catch((err) =>
        setError(err.response?.data?.message || "Unable to load the timetable."),
      );
  }, []);

  const visibleDays = rows.some((row) => row.day === "Sunday")
    ? [...weekdays, "Sunday"]
    : weekdays;

  return (
    <Layout title="Timetable">
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>Weekly timetable</h3>
            <p className="muted">Classes are grouped by day and lecture time.</p>
          </div>
        </div>
        {error ? (
          <div className="error">{error}</div>
        ) : (
          <div className="weekly-schedule-grid">
            {visibleDays.map((day) => {
              const dayRows = rows
                .filter((row) => row.day === day)
                .sort((a, b) => a.startTime.localeCompare(b.startTime));
              return (
                <section className="weekly-day-card" key={day}>
                  <div className="weekly-day-heading">
                    <h4>{day}</h4>
                    <span>{dayRows.length} lectures</span>
                  </div>
                  {dayRows.length ? (
                    <div className="weekly-lecture-list">
                      {dayRows.map((row) => (
                        <article className="weekly-lecture-card" key={row._id}>
                          <div className="weekly-lecture-time">
                            <span>Lecture time</span>
                            <strong>
                              {row.startTime} – {row.endTime}
                            </strong>
                          </div>
                          <div className="weekly-lecture-details">
                            <strong>{row.subjectId?.name || "Subject"}</strong>
                            <span>{row.subjectId?.code || "No subject code"}</span>
                            <span>Faculty: {row.facultyId?.name || "Not assigned"}</span>
                            <span>Room: {row.room || "Not assigned"}</span>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="weekly-day-empty">No lectures scheduled.</p>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </section>
    </Layout>
  );
}

export default StudentTimetable;
