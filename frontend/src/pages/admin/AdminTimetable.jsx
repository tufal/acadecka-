// Admin timetable editor; saved schedule entries drive faculty lecture selection and student timetable views.
import React, { useEffect, useMemo, useState } from "react";
import api from "../../api";
import Layout from "../../components/Layout";

const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const weekdays = days.slice(0, 5);

const emptyForm = {
  day: "Monday",
  subjectId: "",
  facultyId: "",
  startTime: "09:00",
  endTime: "10:00",
  room: "",
};
const semesters = Array.from({ length: 8 }, (_, index) => index + 1);

// Renders timetable filters and forms for creating or editing weekly class slots.
function AdminTimetable() {
  const [section, setSection] = useState("BCA");
  const [semester, setSemester] = useState("1");
  const [facultyFilter, setFacultyFilter] = useState("ALL");
  const [subjects, setSubjects] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingRow, setEditingRow] = useState(null);

  const sectionSubjects = useMemo(
    () =>
      subjects.filter(
        (subject) =>
          subject.section === section &&
          Number(subject.semester || 1) === Number(semester),
      ),
    [subjects, section, semester],
  );
  const sectionFaculty = useMemo(
    () => faculty.filter((person) => person.section === section),
    [faculty, section],
  );
  const selectedSubject = sectionSubjects.find(
    (subject) => subject._id === form.subjectId,
  );
  const sortedRows = useMemo(
    () =>
      [...rows].sort(
        (a, b) =>
          days.indexOf(a.day) - days.indexOf(b.day) ||
          a.startTime.localeCompare(b.startTime),
      ),
    [rows],
  );
  const visibleDays = useMemo(
    () => [
      ...weekdays,
      ...days.slice(5).filter((day) => rows.some((row) => row.day === day)),
    ],
    [rows],
  );

  // Loads schedule rows for the current day, section, and semester filters.
  async function loadSchedule(
    selectedSection,
    selectedSemester,
    selectedFaculty = facultyFilter,
  ) {
    setLoading(true);
    try {
      const response = await api.get("/admin/timetable", {
        params: {
          section: selectedSection,
          semester: selectedSemester,
          ...(selectedFaculty === "ALL" ? {} : { facultyId: selectedFaculty }),
        },
      });
      setRows(response.data);
      setLoadError("");
    } catch (err) {
      setLoadError(
        err.response?.data?.message || "Unable to load this section's timetable.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // Loads subjects and faculty choices used to create timetable entries.
    async function loadOptions() {
      try {
        const [subjectResponse, userResponse] = await Promise.all([
          api.get("/admin/subjects"),
          api.get("/admin/users"),
        ]);
        setSubjects(subjectResponse.data);
        setFaculty(
          userResponse.data.filter(
            (user) => user.role === "FACULTY" && user.active,
          ),
        );
      } catch (err) {
        setLoadError(
          err.response?.data?.message ||
            "Unable to load subjects and faculty. Please try again.",
        );
      }
    }
    loadOptions();
  }, []);

  useEffect(() => {
    loadSchedule(section, semester, facultyFilter);
  }, [section, semester, facultyFilter]);

  // Updates one field in the new timetable lecture form.
  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => {
      if (name === "subjectId") {
        const subject = subjects.find((item) => item._id === value);
        return {
          ...current,
          subjectId: value,
          facultyId: subject?.facultyId?._id || "",
        };
      }
      return { ...current, [name]: value };
    });
    setError("");
    setSuccess("");
  }

  // Copies a timetable row into the edit form.
  function startEditing(row) {
    const subject = subjects.find((item) => item._id === row.subjectId?._id);
    setEditingRow(row);
    setForm({
      day: row.day,
      subjectId: row.subjectId?._id || "",
      facultyId: subject?.facultyId?._id || row.facultyId?._id || "",
      startTime: row.startTime,
      endTime: row.endTime,
      room: row.room || "",
    });
    setError("");
    setSuccess("");
  }

  // Discards pending timetable edits and returns to the schedule list.
  function cancelEditing() {
    setEditingRow(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
  }

  // Creates or updates a timetable slot and refreshes the displayed schedule.
  async function addLecture(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);
    try {
      if (editingRow) {
        await api.patch(`/admin/timetable/${editingRow._id}`, form);
        setSuccess("Timetable class updated successfully.");
        setEditingRow(null);
        setForm(emptyForm);
      } else {
        await api.post("/admin/timetable", {
          ...form,
          section,
          semester: Number(semester),
        });
        setSuccess("Class added to the timetable successfully.");
        setForm((current) => ({
          ...emptyForm,
          day: current.day,
          subjectId: current.subjectId,
          facultyId: current.facultyId,
        }));
      }
      await loadSchedule(section, semester);
    } catch (err) {
      setSuccess("");
      setError(
        err.response?.data?.message ||
          "The timetable entry could not be saved. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Layout title="Timetable Management">
      <div className="admin-page-intro">
        <div>
          <p className="eyebrow">ACADEMIC PLANNING</p>
          <h1>Build the class timetable</h1>
          <p className="muted">
            Add lessons by section, assign the subject teacher, and keep class
            times conflict-free.
          </p>
        </div>
        <label className="section-picker">
          <span>Viewing section</span>
          <select
            value={section}
            onChange={(event) => {
              setSection(event.target.value);
              setFacultyFilter("ALL");
              setError("");
              setSuccess("");
              setForm(emptyForm);
              setEditingRow(null);
            }}
          >
            <option value="BCA">BCA</option>
            <option value="MBA">MBA</option>
            <option value="BSC">BSC</option>
          </select>
        </label>
        <label className="section-picker">
          <span>Viewing semester</span>
          <select
            value={semester}
            onChange={(event) => {
              setSemester(event.target.value);
              setError("");
              setSuccess("");
              setForm(emptyForm);
              setEditingRow(null);
            }}
          >
            {semesters.map((item) => (
              <option value={item} key={item}>
                Semester {item}
              </option>
            ))}
          </select>
        </label>
        <label className="section-picker">
          <span>Viewing faculty</span>
          <select
            value={facultyFilter}
            onChange={(event) => setFacultyFilter(event.target.value)}
          >
            <option value="ALL">All faculty</option>
            {sectionFaculty.map((person) => (
              <option value={person._id} key={person._id}>
                {person.name} · {person.employeeId}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="timetable-summary">
        <div className="timetable-summary-card">
          <span className="summary-icon">▦</span>
          <div>
            <strong>{rows.length}</strong>
            <small>
              {facultyFilter === "ALL" ? "Scheduled classes" : "Faculty classes"}
            </small>
          </div>
        </div>
        <div className="timetable-summary-card">
          <span className="summary-icon faculty-summary-icon">F</span>
          <div>
            <strong>{sectionFaculty.length}</strong>
            <small>Faculty in {section}</small>
          </div>
        </div>
        <div className="timetable-summary-card">
          <span className="summary-icon subject-summary-icon">S</span>
          <div>
            <strong>{sectionSubjects.length}</strong>
            <small>Available subjects · Sem {semester}</small>
          </div>
        </div>
      </div>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>{editingRow ? "Edit a class" : "Add a class"}</h3>
            <p className="muted">
              Choose a subject to use its assigned faculty member for this class.
            </p>
          </div>
          <span className="secure-label">{section} · Semester {semester}</span>
        </div>

        {error && <div className="error form-message">{error}</div>}
        {success && <div className="success-message" role="status">{success}</div>}
        <form onSubmit={addLecture} className="account-form">
          <div className="form-grid timetable-form-grid">
            <label>
              Day <span className="required-mark">*</span>
              <select name="day" value={form.day} onChange={updateField} required>
                {weekdays.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Subject <span className="required-mark">*</span>
              <select
                name="subjectId"
                value={form.subjectId}
                onChange={updateField}
                required
              >
                <option value="">Choose a subject</option>
                {sectionSubjects.map((subject) => (
                  <option key={subject._id} value={subject._id}>
                    {subject.code} · {subject.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Faculty <span className="required-mark">*</span>
              <input
                value={
                  selectedSubject?.facultyId?.name || ""
                }
                readOnly
                required
                placeholder="Select a subject to view its assigned faculty"
              />
            </label>
            <label>
              Start time <span className="required-mark">*</span>
              <input
                name="startTime"
                type="time"
                value={form.startTime}
                onChange={updateField}
                required
              />
            </label>
            <label>
              End time <span className="required-mark">*</span>
              <input
                name="endTime"
                type="time"
                value={form.endTime}
                onChange={updateField}
                required
              />
            </label>
            <label>
              Room
              <input
                name="room"
                value={form.room}
                onChange={updateField}
                placeholder="e.g. Block A · Room 204"
              />
            </label>
          </div>
          <div className="form-actions">
            <span className="muted">
              Section-semester and faculty schedule overlaps are blocked.
            </span>
            <div className="edit-actions">
              {editingRow && (
                <button
                  className="ghost"
                  type="button"
                  onClick={cancelEditing}
                  disabled={saving}
                >
                  Cancel
                </button>
              )}
              <button
                className="primary"
                type="submit"
                disabled={
                  saving ||
                  !sectionSubjects.length ||
                  !sectionFaculty.length ||
                  (!!form.subjectId && !form.facultyId)
                }
              >
                {saving
                  ? "Saving class..."
                  : editingRow
                    ? "Save changes"
                    : "Add to timetable"}
              </button>
            </div>
          </div>
          {!sectionSubjects.length && (
            <p className="form-notice">
              No subjects are set up for {section} yet. Add subjects before
              scheduling classes.
            </p>
          )}
          {!!sectionSubjects.length && !sectionFaculty.length && (
            <p className="form-notice">
              Add an active faculty account in {section} before scheduling
              classes.
            </p>
          )}
          {selectedSubject && !selectedSubject.facultyId && (
            <p className="form-notice">
              Assign a faculty member to {selectedSubject.name} from the Subjects page
              before scheduling it.
            </p>
          )}
        </form>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>{section} · Semester {semester} weekly schedule</h3>
            <p className="muted">
              Classes are grouped by weekday and can be filtered by assigned
              faculty. Select a class to edit its subject or lecture time.
              Subject assignments are managed on the Subjects page.
            </p>
          </div>
        </div>
        {loadError ? (
          <div className="error">{loadError}</div>
        ) : loading ? (
          <p className="muted">Loading timetable...</p>
        ) : (
          <div className="weekly-schedule-grid">
            {visibleDays.map((day) => {
              const dayRows = sortedRows.filter((row) => row.day === day);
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
                          <button
                            className="ghost user-edit-button"
                            type="button"
                            onClick={() => startEditing(row)}
                          >
                            Edit class
                          </button>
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

export default AdminTimetable;
