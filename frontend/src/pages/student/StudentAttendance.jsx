// Shows the student's per-lecture daily attendance and computed subject totals from student attendance APIs.
import React, { useEffect, useState } from "react";
import api from "../../api";
import Layout from "../../components/Layout";

// Loads the student's attendance history and renders lecture records grouped by date.
function StudentAttendance() {
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      api.get("/student/attendance"),
      api.get("/student/attendance/summary"),
    ])
      .then(([attendance, subjects]) => {
        setRows(attendance.data);
        setSummary(subjects.data);
      })
      .catch((err) =>
        setError(err.response?.data?.message || "Unable to load attendance."),
      );
  }, []);

  const attendanceByDate = rows.reduce((groups, row) => {
    const date = new Date(row.date).toISOString().slice(0, 10);
    groups[date] = groups[date] || [];
    groups[date].push(row);
    return groups;
  }, {});
  const groupedDays = Object.entries(attendanceByDate)
    .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
    .map(([date, dayRows]) => ({
      date,
      rows: dayRows.sort((a, b) =>
        String(a.timetableId?.startTime || a.lectureTime || "").localeCompare(
          String(b.timetableId?.startTime || b.lectureTime || ""),
        ),
      ),
    }));

  return (
    <Layout title="Attendance">
      {error && <div className="error">{error}</div>}
      <section className="panel">
        <h3>Daily Attendance</h3>
        <p className="muted">
          Each row shows all recorded lectures and attendance for that date.
        </p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Lecture time</th>
                <th>Subject</th>
                <th>Attendance</th>
              </tr>
            </thead>
            <tbody>
              {groupedDays.map(({ date, rows: dayRows }) => (
                <tr key={date}>
                  <td>{date.split("-").reverse().join("/")}</td>
                  {["time", "subject", "status"].map((field) => (
                    <td key={field}>
                      <div className="attendance-day-details">
                        {dayRows.map((row) => (
                          <div className="attendance-day-detail" key={row._id}>
                            {field === "time" &&
                              (row.timetableId
                                ? `${row.timetableId.startTime}-${row.timetableId.endTime}`
                                : row.lectureTime || "—")}
                            {field === "subject" &&
                              (row.subjectId?.name || row.subjectId?.code || "—")}
                            {field === "status" && (
                              <span
                                className={
                                  row.status === "ABSENT"
                                    ? "badge absent"
                                    : "badge present"
                                }
                              >
                                {row.status}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
              {!error && rows.length === 0 && (
                <tr>
                  <td colSpan="4" className="muted">
                    No attendance has been recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <h3>Subject Summary</h3>
        <table>
          <thead>
            <tr>
              <th>Subject</th>
              <th>Present</th>
              <th>Total</th>
              <th>Attendance</th>
            </tr>
          </thead>
          <tbody>
            {summary.map((subject) => (
              <tr key={subject.code}>
                <td>{subject.subject}</td>
                <td>{subject.present}</td>
                <td>{subject.total}</td>
                <td>{subject.percentage}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </Layout>
  );
}

export default StudentAttendance;
