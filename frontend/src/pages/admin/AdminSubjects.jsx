// Admin subject management; saved assignments feed timetable setup and faculty attendance workflows.
import React, { useEffect, useMemo, useState } from "react";
import api from "../../api";
import Layout from "../../components/Layout";

const sections = ["BCA", "MBA", "BSC"];
const semesters = Array.from({ length: 8 }, (_, index) => index + 1);
const emptyForm = {
  code: "",
  name: "",
  section: "BCA",
  semester: "1",
  facultyId: "",
};

// Renders subject assignment filters, editing forms, and the subject list.
function AdminSubjects() {
  const [subjects, setSubjects] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [section, setSection] = useState("BCA");
  const [semester, setSemester] = useState("1");
  const [form, setForm] = useState(emptyForm);
  const [editingSubject, setEditingSubject] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");

  const sectionFaculty = useMemo(
    () => faculty.filter((person) => person.section === form.section),
    [faculty, form.section],
  );
  const visibleSubjects = useMemo(
    () =>
      subjects.filter(
        (subject) =>
          subject.section === section &&
          Number(subject.semester || 1) === Number(semester),
      ),
    [subjects, section, semester],
  );

  // Loads subjects so administrators can filter, edit, and assign courses.
  async function loadSubjects() {
    setLoading(true);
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
      setLoadError("");
    } catch (err) {
      setLoadError(
        err.response?.data?.message ||
          "Unable to load subjects and faculty accounts.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSubjects();
  }, []);

  // Updates the active subject form field.
  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: value,
      ...(name === "section" ? { facultyId: "" } : {}),
    }));
    setError("");
    setSuccess("");
  }

  // Changes section and resets incompatible subject assignments.
  function changeSection(value) {
    setSection(value);
    setEditingSubject(null);
    setForm((current) => ({
      ...current,
      section: value,
      semester,
      facultyId: "",
    }));
  }

  // Changes semester while keeping the selected faculty/subject form consistent.
  function changeSemester(value) {
    setSemester(value);
    setEditingSubject(null);
    setForm((current) => ({
      ...current,
      section,
      semester: value,
    }));
  }

  // Copies an existing subject into the edit form.
  function startEditing(subject) {
    setEditingSubject(subject);
    setForm({
      code: subject.code,
      name: subject.name,
      section: subject.section,
      semester: String(subject.semester || 1),
      facultyId: subject.facultyId?._id || "",
    });
    setError("");
    setSuccess("");
  }

  // Exits edit mode and clears unsaved subject changes.
  function cancelEditing() {
    setEditingSubject(null);
    setForm({ ...emptyForm, section, semester });
    setError("");
    setSuccess("");
  }

  // Creates or updates the subject through the admin subject API.
  async function saveSubject(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);
    try {
      if (editingSubject) {
        await api.patch(`/admin/subjects/${editingSubject._id}`, form);
        setSuccess("Subject assignment updated successfully.");
      } else {
        await api.post("/admin/subjects", form);
        setSuccess("Subject added successfully.");
      }
      setEditingSubject(null);
      setForm({ ...emptyForm, section, semester });
      await loadSubjects();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save this subject.");
    } finally {
      setSaving(false);
    }
  }

  // Confirms and removes a subject using the backend's assignment checks.
  async function deleteSubject(subject) {
    if (
      !window.confirm(
        `Delete ${subject.code} · ${subject.name}? Subjects used in a timetable, attendance or results cannot be deleted.`,
      )
    )
      return;

    setError("");
    setSuccess("");
    setDeletingId(subject._id);
    try {
      await api.delete(`/admin/subjects/${subject._id}`);
      setSuccess(`${subject.name} was deleted.`);
      if (editingSubject?._id === subject._id) cancelEditing();
      await loadSubjects();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to delete this subject.");
    } finally {
      setDeletingId("");
    }
  }

  return (
    <Layout title="Subject Management">
      <div className="admin-page-intro">
        <div>
          <p className="eyebrow">ACADEMIC SETUP</p>
          <h1>Subjects & faculty assignments</h1>
          <p className="muted">
            Organize subjects by section and semester, then assign each subject
            to its faculty member.
          </p>
        </div>
        <div className="subject-count-card">
          <span className="summary-icon subject-summary-icon">S</span>
          <span>
            <strong>{subjects.length}</strong>
            <small>Configured subjects</small>
          </span>
        </div>
      </div>

      <div className="subject-filter-bar">
        <label className="section-picker">
          <span>Section</span>
          <select
            value={section}
            onChange={(event) => changeSection(event.target.value)}
          >
            {sections.map((item) => (
              <option value={item} key={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="section-picker">
          <span>Semester</span>
          <select
            value={semester}
            onChange={(event) => changeSemester(event.target.value)}
          >
            {semesters.map((item) => (
              <option value={item} key={item}>
                Semester {item}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section className="panel subject-form-panel">
        <div className="panel-heading">
          <div>
              <h3>
                {editingSubject ? "Edit subject assignment" : "Add a subject"}
              </h3>
              <p>
                Choose the semester and the faculty responsible for this subject.
              </p>
          </div>
          {editingSubject && (
            <button
              className="ghost"
              type="button"
              onClick={cancelEditing}
              disabled={saving}
            >
              Cancel
            </button>
          )}
        </div>
        {error && <div className="error form-message" role="alert">{error}</div>}
        {success && <div className="success-message" role="status">{success}</div>}
        <form className="form-grid subject-form" onSubmit={saveSubject}>
          <label>
            Subject code <span className="required-mark">*</span>
            <input
              name="code"
              value={form.code}
              onChange={updateField}
              minLength={2}
              maxLength={20}
              pattern="[A-Za-z0-9_-]+"
              placeholder="e.g. BCA201"
              required
            />
          </label>
          <label>
            Subject name <span className="required-mark">*</span>
            <input
              name="name"
              value={form.name}
              onChange={updateField}
              minLength={2}
              maxLength={120}
              placeholder="e.g. Data Structures"
              required
            />
          </label>
          <label>
            Section <span className="required-mark">*</span>
            <select name="section" value={form.section} onChange={updateField}>
              {sections.map((item) => (
                <option value={item} key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label>
            Semester <span className="required-mark">*</span>
            <select name="semester" value={form.semester} onChange={updateField}>
              {semesters.map((item) => (
                <option value={item} key={item}>Semester {item}</option>
              ))}
            </select>
          </label>
          <label>
            Faculty <span className="required-mark">*</span>
            <select
              name="facultyId"
              value={form.facultyId}
              onChange={updateField}
              required
            >
              <option value="">Choose faculty</option>
              {sectionFaculty.map((person) => (
                <option value={person._id} key={person._id}>
                  {person.name}{person.employeeId ? ` · ${person.employeeId}` : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="subject-form-actions">
            <span className="muted">
              Faculty options are limited to active accounts in {form.section}.
            </span>
            <button
              className="primary"
              type="submit"
              disabled={saving || !sectionFaculty.length}
            >
              {saving
                ? "Saving..."
                : editingSubject
                  ? "Save changes"
                  : "Add subject"}
            </button>
          </div>
        </form>
        {!sectionFaculty.length && (
          <p className="form-notice">
            Add an active faculty account in {form.section} before assigning subjects.
          </p>
        )}
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>{section} · Semester {semester} subjects</h3>
            <p>Each subject is linked to its assigned faculty member.</p>
          </div>
          <span className="secure-label">{visibleSubjects.length} subjects</span>
        </div>
        {loadError ? (
          <div className="error" role="alert">{loadError}</div>
        ) : loading ? (
          <p className="muted">Loading subject assignments...</p>
        ) : visibleSubjects.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Code</th>
                  <th>Faculty</th>
                  <th>Section</th>
                  <th>Semester</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleSubjects.map((subject) => (
                  <tr key={subject._id}>
                    <td><strong>{subject.name}</strong></td>
                    <td>{subject.code}</td>
                    <td>
                      {subject.facultyId?.name || "Not assigned"}
                      {subject.facultyId?.employeeId && (
                        <small className="subject-faculty-id">
                          {subject.facultyId.employeeId}
                        </small>
                      )}
                    </td>
                    <td>{subject.section}</td>
                    <td>{subject.semester || 1}</td>
                    <td>
                      <div className="user-row-actions">
                        <button
                          className="ghost user-edit-button"
                          type="button"
                          onClick={() => startEditing(subject)}
                        >
                          Edit
                        </button>
                        <button
                          className="ghost user-delete-button"
                          type="button"
                          disabled={deletingId === subject._id}
                          onClick={() => deleteSubject(subject)}
                        >
                          {deletingId === subject._id ? "Deleting..." : "Delete"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="subject-empty-state">
            <span className="summary-icon subject-summary-icon">S</span>
            <strong>No subjects yet</strong>
            <p>Add a subject for {section}, semester {semester} using the form above.</p>
          </div>
        )}
      </section>
    </Layout>
  );
}

export default AdminSubjects;
