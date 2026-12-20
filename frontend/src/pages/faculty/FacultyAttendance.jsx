// Faculty attendance workflow: loads a scheduled lecture, records student statuses, or marks that lecture/date as a holiday.
import React, { useEffect, useMemo, useState } from "react";
import api from "../../api";
import Layout from "../../components/Layout";

const attendanceMobileStyles = `
  @media (max-width: 700px) {
    .attendance-selector,
    .attendance-records-panel {
      margin-inline: 0;
    }

    .attendance-controls {
      display: grid !important;
      grid-template-columns: 1fr;
      gap: 10px;
    }

    .attendance-controls label,
    .attendance-controls input,
    .attendance-controls select,
    .attendance-load-button,
    .attendance-holiday-button {
      width: 100%;
      box-sizing: border-box;
    }

    .attendance-head,
    .panel-heading {
      align-items: flex-start;
      gap: 10px;
    }

    .attendance-summary {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }

    .attendance-summary-item {
      min-width: 0;
    }

    .attendance-bulk-actions {
      grid-column: 1 / -1;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
      width: 100%;
    }

    .attendance-bulk-actions button {
      width: 100%;
      margin: 0;
    }

    .attendance-table-wrap {
      display: none;
    }

    .attendance-mobile-roster {
      display: grid;
      gap: 10px;
    }

    .attendance-mobile-card {
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      background: #fff;
      padding: 12px;
    }

    .attendance-mobile-card-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 10px;
    }

    .attendance-mobile-card-head strong {
      display: block;
      font-size: 15px;
    }

    .attendance-mobile-card-head small {
      display: block;
      color: #64748b;
      margin-top: 3px;
    }

    .attendance-mobile-card .attendance-toggle {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      width: 100%;
    }

    .attendance-mobile-card .attendance-toggle button {
      width: 100%;
    }

    .attendance-save-bar {
      position: sticky;
      bottom: 0;
      z-index: 5;
      display: grid;
      grid-template-columns: 1fr;
      gap: 8px;
      margin-inline: -12px;
      margin-bottom: -12px;
      padding: 10px 12px;
      background: #fff;
      border-top: 1px solid #e2e8f0;
    }

    .attendance-save-button {
      width: 100%;
    }
  }

  @media (min-width: 701px) {
    .attendance-mobile-roster {
      display: none;
    }
  }
`;

// Builds a local calendar date for the date input without shifting it through UTC.
// Returns today's local date for the attendance date picker.
function localDate() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

// Coordinates schedule loading, roster edits, attendance saves, and lecture holidays.
function FacultyAttendance() {
  const [lectures, setLectures] = useState([]);
  const [timetableId, setTimetableId] = useState("");
  const [students, setStudents] = useState([]);
  const [loadedSelection, setLoadedSelection] = useState("");
  const [isHoliday, setIsHoliday] = useState(false);
  const [date, setDate] = useState(localDate);
  const [message, setMessage] = useState("");
  const [warning, setWarning] = useState("");
  const [error, setError] = useState("");
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const lecture = lectures.find((item) => item._id === timetableId);
  const subject = lecture?.subjectId;
  const section = lecture?.section || "";
  const currentSelection = timetableId ? `${timetableId}:${date}` : "";
  const attendanceLoaded =
    Boolean(timetableId) && loadedSelection === currentSelection;
  const presentCount = useMemo(
    () => students.filter((student) => student.status === "PRESENT").length,
    [students],
  );
  const absentCount = useMemo(
    () => students.filter((student) => student.status === "ABSENT").length,
    [students],
  );

  useEffect(() => {
    let cancelled = false;
    setScheduleLoading(true);
    api
      .get(`/faculty/schedule/${date}`)
      .then((response) => {
        if (cancelled) return;
        setLectures(response.data);
        setTimetableId((currentId) =>
          response.data.some((item) => item._id === currentId)
            ? currentId
            : "",
        );
        setError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setLectures([]);
          setTimetableId("");
          setError(
            err.response?.data?.message || "Unable to load your timetable.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setScheduleLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [date]);

  // Clears stale success, warning, and error messages after an input/action changes.
  function clearFeedback() {
    setMessage("");
    setWarning("");
    setError("");
  }

  // Requests roster and saved statuses for the selected lecture/date.
  async function load() {
    if (!timetableId) {
      setError("Select a scheduled lecture first.");
      return;
    }
    clearFeedback();
    setLoading(true);
    setStudents([]);
    setLoadedSelection("");
    try {
      const response = await api.get(
        `/faculty/attendance/lecture/${timetableId}/${date}`,
      );
      setIsHoliday(response.data.isHoliday);
      if (response.data.isHoliday) {
        setStudents([]);
        setMessage("This lecture is marked as a holiday and is not counted.");
        return;
      }
      setStudents(
        response.data.students.map((student) => ({
          ...student,
          status: student.status || "PRESENT",
        })),
      );
      setLoadedSelection(currentSelection);
      if (response.data.students.length === 0)
        setMessage("No active students are assigned to this lecture's section and semester.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load attendance.",
      );
    } finally {
      setLoading(false);
    }
  }

  // Changes one student's unsaved attendance status in the roster.
  function setStatus(id, status) {
    setStudents((current) =>
      current.map((student) =>
        student._id === id ? { ...student, status } : student,
      ),
    );
    clearFeedback();
  }

  // Applies a present/absent status to every student currently loaded.
  function setAllStatuses(status) {
    setStudents((current) =>
      current.map((student) => ({ ...student, status })),
    );
    clearFeedback();
  }

  // Creates or removes a per-lecture/date holiday through the faculty API.
  // Creates or removes a per-lecture/date holiday through the faculty API.
  async function toggleHoliday() {
    if (!timetableId || saving || loading) return;
    const confirmed = window.confirm(
      isHoliday
        ? `Remove the holiday for ${subject?.name || "this lecture"} on ${date}? You can then record attendance.`
        : `Mark ${subject?.name || "this lecture"} on ${date} as a holiday? Any attendance already saved for this lecture will be removed and will not count.`,
    );
    if (!confirmed) return;

    clearFeedback();
    setSaving(true);
    try {
      if (isHoliday) {
        await api.delete(
          `/faculty/attendance/holiday/${timetableId}/${date}`,
        );
        setIsHoliday(false);
        setStudents([]);
        setLoadedSelection("");
        setMessage("Holiday removed. Load the lecture to record attendance.");
      } else {
        const response = await api.post("/faculty/attendance/holiday", {
          date,
          timetableId,
        });
        setIsHoliday(true);
        setStudents([]);
        setLoadedSelection("");
        setMessage(response.data.message);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to update this lecture holiday.",
      );
    } finally {
      setSaving(false);
    }
  }

  // Confirms and persists all roster statuses, then displays the backend totals.
  async function save() {
    if (!attendanceLoaded || saving) return;
    const confirmed = window.confirm(
      `Confirm saving attendance for ${students.length} students in ${subject?.name || "this subject"} (${section}, Semester ${
        lecture?.semester || subject?.semester || 1
      }) on ${date}?\n\nExisting records for this lecture and date will be updated.`,
    );
    if (!confirmed) return;
    clearFeedback();
    setSaving(true);
    try {
      const response = await api.post("/faculty/attendance", {
        date,
        timetableId,
        records: students.map((student) => ({
          studentId: student._id,
          status: student.status,
        })),
      });
      setLoadedSelection(currentSelection);
      setMessage(
        `${response.data.message}. ${response.data.count} student records saved (${response.data.present} present, ${response.data.absent} absent).`,
      );
      setWarning(response.data.warning || "");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to save attendance. Check your connection and try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Layout title="Take Attendance">
      <section className="panel attendance-selector">
        <div className="panel-heading">
          <div>
            <h3>Choose a scheduled lecture</h3>
            <p>Select a weekday and one of your timetable lectures to record attendance.</p>
          </div>
          {lecture && (
            <span className="secure-label">
              {lecture.section} · Semester {lecture.semester || subject?.semester || 1}
            </span>
          )}
        </div>
        <div className="attendance-controls">
          <label>
            Attendance date
            <input
              type="date"
              value={date}
              disabled={loading || saving}
              onChange={(event) => {
                setDate(event.target.value);
                setStudents([]);
                setLoadedSelection("");
                setIsHoliday(false);
                clearFeedback();
              }}
            />
          </label>
          <label>
            Scheduled lecture
            <select
              value={timetableId}
              disabled={scheduleLoading || loading || saving}
              onChange={(event) => {
                setTimetableId(event.target.value);
                setStudents([]);
                setLoadedSelection("");
                setIsHoliday(false);
                clearFeedback();
              }}
            >
              <option value="">
                {scheduleLoading ? "Loading timetable..." : "Choose a lecture"}
              </option>
              {lectures.map((item) => (
                <option value={item._id} key={item._id}>
                  {item.startTime}–{item.endTime} · {item.subjectId?.code}{" "}
                  {item.subjectId?.name} · {item.section}, Sem{" "}
                  {item.semester || item.subjectId?.semester || 1}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary attendance-load-button"
            type="button"
            onClick={load}
            disabled={loading || saving || scheduleLoading || !timetableId}
          >
            {loading ? "Loading students..." : "Load attendance"}
          </button>
          <button
            className="ghost attendance-holiday-button"
            type="button"
            onClick={toggleHoliday}
            disabled={scheduleLoading || loading || saving || !timetableId}
          >
            {saving
              ? "Updating..."
              : isHoliday
                ? "Remove holiday"
                : "Mark holiday"}
          </button>
        </div>
        {!scheduleLoading && lectures.length === 0 && !error && (
          <p className="form-notice">
            No lectures are scheduled for your account on this day. Ask the
            administrator to add your classes to the timetable.
          </p>
        )}
      </section>

      {error && (
        <div className="error attendance-feedback" role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className="success-message attendance-feedback" role="status">
          {message}
        </div>
      )}
      {warning && (
        <div className="attendance-warning attendance-feedback" role="status">
          {warning}
        </div>
      )}

      <section className="panel attendance-records-panel">
        <div className="attendance-head">
          <div>
            <h3>Student attendance</h3>
            <p className="muted">
              {attendanceLoaded
                ? `${lecture?.startTime}–${lecture?.endTime} · ${subject?.name} · ${section} · Semester ${
                    lecture?.semester || subject?.semester || 1
                  } · ${date}`
                : "Choose a scheduled lecture and date, then load the student list."}
            </p>
          </div>
          {attendanceLoaded && (
            <span className="edit-badge">Ready to save</span>
          )}
        </div>

        {isHoliday && (
          <div className="attendance-holiday-notice" role="status">
            This lecture is a holiday on {date}. No attendance is recorded or
            counted for this lecture.
          </div>
        )}

        {attendanceLoaded && (
          <>
            <div className="attendance-summary">
              <div className="attendance-summary-item">
                <span className="attendance-summary-icon">♙</span>
                <span><strong>{students.length}</strong><small>Students</small></span>
              </div>
              <div className="attendance-summary-item attendance-summary-present">
                <span className="attendance-summary-icon">✓</span>
                <span><strong>{presentCount}</strong><small>Present</small></span>
              </div>
              <div className="attendance-summary-item attendance-summary-absent">
                <span className="attendance-summary-icon">×</span>
                <span><strong>{absentCount}</strong><small>Absent</small></span>
              </div>
              <div className="attendance-bulk-actions">
                <button
                  className="ghost"
                  type="button"
                  onClick={() => setAllStatuses("PRESENT")}
                  disabled={saving || presentCount === students.length}
                >
                  Mark all present
                </button>
                <button
                  className="ghost"
                  type="button"
                  onClick={() => setAllStatuses("ABSENT")}
                  disabled={saving || absentCount === students.length}
                >
                  Mark all absent
                </button>
              </div>
            </div>

            <div className="table-scroll attendance-table-wrap">
              <table className="attendance-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Enrollment</th>
                    <th>Student</th>
                    <th>Status</th>
                    <th>Mark attendance</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student, index) => (
                    <tr key={student._id}>
                      <td className="attendance-row-number">
                        {String(index + 1).padStart(2, "0")}
                      </td>
                      <td>{student.enrollmentNo || "—"}</td>
                      <td><strong>{student.name}</strong></td>
                      <td>
                        <span
                          className={`attendance-status ${
                            student.status === "PRESENT"
                              ? "attendance-status-present"
                              : "attendance-status-absent"
                          }`}
                        >
                          {student.status}
                        </span>
                      </td>
                      <td>
                        <div
                          className="attendance-toggle"
                          role="group"
                          aria-label={`Attendance for ${student.name}`}
                        >
                          <button
                            className={
                              student.status === "PRESENT" ? "active-present" : ""
                            }
                            type="button"
                            onClick={() => setStatus(student._id, "PRESENT")}
                            disabled={saving}
                            aria-pressed={student.status === "PRESENT"}
                          >
                            Present
                          </button>
                          <button
                            className={
                              student.status === "ABSENT" ? "active-absent" : ""
                            }
                            type="button"
                            onClick={() => setStatus(student._id, "ABSENT")}
                            disabled={saving}
                            aria-pressed={student.status === "ABSENT"}
                          >
                            Absent
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!students.length && (
                    <tr>
                      <td colSpan="5" className="empty-state">
                        No active students are assigned to this lecture.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="attendance-save-bar">
              <span className="muted">
                {presentCount} present · {absentCount} absent
              </span>
              <button
                className="primary attendance-save-button"
                type="button"
                onClick={save}
                disabled={
                  saving || loading || !attendanceLoaded || students.length === 0
                }
              >
                {saving ? (
                  <>
                    <span className="attendance-spinner" aria-hidden="true" />
                    Saving attendance...
                  </>
                ) : (
                  "Save attendance"
                )}
              </button>
            </div>
          </>
        )}

        {!attendanceLoaded && loading && (
          <div className="attendance-loading" role="status">
            <span className="attendance-spinner" aria-hidden="true" />
            <span>Loading students and saved attendance...</span>
          </div>
        )}
        {!attendanceLoaded && !loading && !error && !message && (
          <div className="faculty-empty-state attendance-empty">
            <span aria-hidden="true">✓</span>
            <strong>Attendance is ready when you are</strong>
            <p>Select a lecture from your timetable to load its class list.</p>
          </div>
        )}
        {!attendanceLoaded && !loading && students.length === 0 && message && (
          <div className="faculty-empty-state attendance-empty">
            <span aria-hidden="true">♙</span>
            <strong>No students in this subject yet</strong>
            <p>Check the subject's section and semester assignment.</p>
          </div>
        )}
      </section>
    </Layout>
  );
}

export default FacultyAttendance;
