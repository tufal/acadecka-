// Admin student/faculty account management, including account lifecycle and role-specific assignments.
import React, { useEffect, useState } from "react";
import api from "../../api";
import Layout from "../../components/Layout";

const emptyForm = {
  name: "",
  email: "",
  password: "",
  section: "BCA",
  enrollmentNo: "",
  employeeId: "",
  stream: "",
  year: "1",
  semester: "1",
  division: "A",
  mobile: "",
};

// Renders account creation and account management for the selected student/faculty role.
function AdminUsers({ accountType = "FACULTY" }) {
  const [users, setUsers] = useState([]);
  const role = accountType;
  const isStudentPage = role === "STUDENT";
  const [form, setForm] = useState(emptyForm);
  const [credentials, setCredentials] = useState(null);
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [editingFaculty, setEditingFaculty] = useState(null);
  const [editingStudent, setEditingStudent] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState("");
  const [studentYear, setStudentYear] = useState("ALL");
  const [studentSemester, setStudentSemester] = useState("ALL");
  const [enrollmentSort, setEnrollmentSort] = useState("asc");
  const facultyUsers = users.filter((user) => user.role === "FACULTY");
  const studentUsers = users.filter((user) => user.role === "STUDENT");
  const [studentSection, setStudentSection] = useState("BCA");
  const sectionStudents = studentUsers.filter(
    (user) => user.section === studentSection,
  );
  const studentYears = [...new Set(
    sectionStudents
      .map((student) => Number(student.year))
      .filter((year) => Number.isFinite(year) && year > 0),
  )].sort((a, b) => a - b);
  const studentSemesters = [...new Set(
    sectionStudents
      .filter(
        (student) =>
          studentYear === "ALL" || Number(student.year) === Number(studentYear),
      )
      .map((student) => Number(student.semester))
      .filter((semester) => Number.isFinite(semester) && semester > 0),
  )].sort((a, b) => a - b);
  const filteredSectionStudents = sectionStudents
    .filter(
      (student) =>
        (studentYear === "ALL" || Number(student.year) === Number(studentYear)) &&
        (studentSemester === "ALL" ||
          Number(student.semester) === Number(studentSemester)),
    )
    .sort((a, b) => {
      const enrollmentA = String(a.enrollmentNo || "").trim();
      const enrollmentB = String(b.enrollmentNo || "").trim();
      if (!enrollmentA || !enrollmentB)
        return enrollmentA ? -1 : enrollmentB ? 1 : 0;
      const comparison = enrollmentA.localeCompare(enrollmentB, undefined, {
        numeric: true,
        sensitivity: "base",
      });
      return enrollmentSort === "asc" ? comparison : -comparison;
    });

  // Loads accounts of the currently selected student or faculty type.
  async function loadUsers() {
    try {
      const response = await api.get("/admin/users");
      setUsers(response.data);
      setLoadError("");
    } catch (err) {
      setLoadError(
        err.response?.data?.message || "Unable to load user accounts.",
      );
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  // Updates a field in the account creation form.
  function updateField(event) {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
    setError("");
    setCredentials(null);
  }

  // Loads a faculty account into its edit form.
  function startEditingFaculty(user) {
    setEditingStudent(null);
    setEditingFaculty(user);
    setEditForm({
      name: user.name,
      email: user.email,
      employeeId: user.employeeId || "",
      section: user.section || "BCA",
      password: "",
    });
    setActionError("");
    setActionMessage(null);
  }

  // Loads a student account into its edit form.
  function startEditingStudent(user) {
    setEditingFaculty(null);
    setEditingStudent(user);
    setEditForm({
      name: user.name,
      email: user.email,
      password: "",
      enrollmentNo: user.enrollmentNo || "",
      section: user.section || "BCA",
      stream: user.stream || "",
      year: user.year || "",
      semester: user.semester || "",
      division: user.division || "",
      mobile: user.mobile || "",
    });
    setActionError("");
    setActionMessage(null);
  }

  // Updates a field in the active account-edit form.
  function updateEditField(event) {
    setEditForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
    setActionError("");
  }

  // Saves faculty profile changes to the admin API.
  async function saveFaculty(event) {
    event.preventDefault();
    setActionError("");
    setActionMessage(null);
    setSavingEdit(true);
    const payload = {
      name: editForm.name,
      email: editForm.email,
      employeeId: editForm.employeeId,
      section: editForm.section,
      ...(editForm.password ? { password: editForm.password } : {}),
    };

    try {
      await api.patch(`/admin/faculty/${editingFaculty._id}`, payload);
      setActionMessage({
        type: "success",
        text: `${editForm.name.trim()}'s faculty account was updated.`,
      });
      setEditingFaculty(null);
      setEditForm(null);
      await loadUsers();
    } catch (err) {
      setActionError(
        err.response?.data?.message || "Faculty account could not be updated.",
      );
    } finally {
      setSavingEdit(false);
    }
  }

  // Saves student academic/account changes to the admin API.
  async function saveStudent(event) {
    event.preventDefault();
    setActionError("");
    setActionMessage(null);
    setSavingEdit(true);
    const payload = {
      name: editForm.name,
      email: editForm.email,
      enrollmentNo: editForm.enrollmentNo,
      section: editForm.section,
      stream: editForm.stream,
      year: editForm.year ? Number(editForm.year) : "",
      semester: editForm.semester ? Number(editForm.semester) : "",
      division: editForm.division,
      mobile: editForm.mobile,
      ...(editForm.password ? { password: editForm.password } : {}),
    };

    try {
      await api.patch(`/admin/students/${editingStudent._id}`, payload);
      setActionMessage({
        type: "success",
        text: `${editForm.name.trim()}'s student account was updated.`,
      });
      setEditingStudent(null);
      setEditForm(null);
      await loadUsers();
    } catch (err) {
      setActionError(
        err.response?.data?.message || "Student account could not be updated.",
      );
    } finally {
      setSavingEdit(false);
    }
  }

  // Confirms and removes a faculty account and handles its linked assignments.
  async function deleteFaculty(user) {
    const confirmed = window.confirm(
      `Permanently delete ${user.name}'s faculty account?\n\nTheir timetable classes will be removed. Existing student attendance history will be kept.`,
    );
    if (!confirmed) return;

    setActionError("");
    setActionMessage(null);
    setActionLoadingId(user._id);
    try {
      const response = await api.delete(`/admin/faculty/${user._id}`);
      setActionMessage({ type: "success", text: response.data.message });
      if (editingFaculty?._id === user._id) {
        setEditingFaculty(null);
        setEditForm(null);
      }
      await loadUsers();
    } catch (err) {
      setActionError(
        err.response?.data?.message || "Faculty account could not be deleted.",
      );
    } finally {
      setActionLoadingId("");
    }
  }

  // Confirms student account deletion together with dependent records.
  async function deleteStudent(user) {
    const confirmed = window.confirm(
      `Permanently delete ${user.name}'s student account?\n\nTheir attendance, marks, and notifications will also be permanently deleted.`,
    );
    if (!confirmed) return;

    setActionError("");
    setActionMessage(null);
    setActionLoadingId(user._id);
    try {
      const response = await api.delete(`/admin/students/${user._id}`);
      setActionMessage({ type: "success", text: response.data.message });
      if (editingStudent?._id === user._id) {
        setEditingStudent(null);
        setEditForm(null);
      }
      await loadUsers();
    } catch (err) {
      setActionError(
        err.response?.data?.message || "Student account could not be deleted.",
      );
    } finally {
      setActionLoadingId("");
    }
  }

  // Creates a student or faculty account according to the selected management mode.
  async function createAccount(event) {
    event.preventDefault();
    setError("");
    setCredentials(null);
    setLoading(true);
    const payload =
      role === "STUDENT"
        ? {
            ...form,
            year: Number(form.year),
            semester: Number(form.semester),
          }
        : {
            name: form.name,
            email: form.email,
            password: form.password,
            employeeId: form.employeeId,
            section: form.section,
          };

    try {
      await api.post(`/admin/${role === "STUDENT" ? "students" : "faculty"}`, payload);
      setCredentials({
        email: form.email.trim(),
        password: form.password,
        role,
      });
      setForm(emptyForm);
      setShowPassword(false);
      await loadUsers();
    } catch (err) {
      setError(
        err.response?.data?.message || "Account could not be created. Try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Layout title={isStudentPage ? "Student Accounts" : "Faculty Accounts"}>
      <div
        className={`admin-page-intro account-page-intro ${
          isStudentPage ? "student-account-page" : "faculty-account-page"
        }`}
      >
        <div>
          <p className="eyebrow">
            {isStudentPage ? "STUDENT MANAGEMENT" : "FACULTY MANAGEMENT"}
          </p>
          <h1>
            {isStudentPage
              ? "Manage student accounts"
              : "Manage faculty accounts"}
          </h1>
          <p className="muted">
            {isStudentPage
              ? "Create, organize, and manage student access."
              : "Create and manage faculty access and profiles."}
          </p>
        </div>
        <div className="admin-intro-stat">
          <strong>
            {isStudentPage ? studentUsers.length : facultyUsers.length}
          </strong>
          <span>{isStudentPage ? "Students" : "Faculty"}</span>
        </div>
      </div>

      <section className="panel account-panel">
        <div className="panel-heading">
          <div>
            <h3>Create {isStudentPage ? "student" : "faculty"} account</h3>
            <p className="muted">
              {isStudentPage
                ? "Students verify a code sent to their registered email when signing in."
                : "Faculty can sign in with their email and password."}
            </p>
          </div>
          <span className="secure-label">Password protected</span>
        </div>

        {error && <div className="error form-message">{error}</div>}
        {credentials && (
          <div className="credential-result" role="status">
            <strong>Account created successfully</strong>
            <p>
              Share these sign-in details with the {credentials.role.toLowerCase()}.
              The password is shown only in this admin session.
            </p>
            <div className="credential-values">
              <span>
                <small>Login email</small>
                <code>{credentials.email}</code>
              </span>
              <span>
                <small>Temporary password</small>
                <code>{credentials.password}</code>
              </span>
              <a
                className="credential-login"
                href={`/login/${credentials.role.toLowerCase()}`}
                target="_blank"
                rel="noreferrer"
              >
                Open login
              </a>
            </div>
          </div>
        )}

        <form onSubmit={createAccount} className="account-form">
          <div className="form-grid">
            <label>
              Full name <span className="required-mark">*</span>
              <input
                name="name"
                value={form.name}
                onChange={updateField}
                placeholder="Enter full name"
                autoComplete="name"
                required
              />
            </label>
            <label>
              Email address <span className="required-mark">*</span>
              <input
                name="email"
                type="email"
                value={form.email}
                onChange={updateField}
                placeholder="name@college.edu"
                autoComplete="email"
                required
              />
            </label>
            <label>
              Password <span className="required-mark">*</span>
              <div className="password-input-row">
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={updateField}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="ghost password-toggle"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <small className="field-hint">
                {role === "STUDENT"
                  ? "The student must verify a code sent to this registered email at login."
                  : "Set a password you can share securely with the account owner."}
              </small>
            </label>
            <label>
              Section <span className="required-mark">*</span>
              <select
                name="section"
                value={form.section}
                onChange={updateField}
                required
              >
                <option value="BCA">BCA</option>
                <option value="MBA">MBA</option>
                <option value="BSC">BSC</option>
              </select>
            </label>
            {role === "FACULTY" ? (
              <label>
                Employee ID <span className="required-mark">*</span>
                <input
                  name="employeeId"
                  value={form.employeeId}
                  onChange={updateField}
                  placeholder="e.g. BCA-F06"
                  required
                />
              </label>
            ) : (
              <>
                <label>
                  Enrollment number <span className="required-mark">*</span>
                  <input
                    name="enrollmentNo"
                    value={form.enrollmentNo}
                    onChange={updateField}
                    placeholder="College enrollment number"
                    required
                  />
                </label>
                <label>
                  Stream
                  <input
                    name="stream"
                    value={form.stream}
                    onChange={updateField}
                    placeholder="Defaults to section"
                  />
                </label>
                <label>
                  Year
                  <input
                    name="year"
                    type="number"
                    min="1"
                    value={form.year}
                    onChange={updateField}
                  />
                </label>
                <label>
                  Semester
                  <input
                    name="semester"
                    type="number"
                    min="1"
                    value={form.semester}
                    onChange={updateField}
                  />
                </label>
                <label>
                  Division
                  <input
                    name="division"
                    value={form.division}
                    onChange={updateField}
                    placeholder="e.g. A"
                  />
                </label>
                <label>
                  Mobile number
                  <input
                    name="mobile"
                    type="tel"
                    value={form.mobile}
                    onChange={updateField}
                    placeholder="Optional"
                  />
                </label>
              </>
            )}
          </div>
          <div className="form-actions">
            <span className="muted">
              {role === "STUDENT"
                ? "Student login also requires a one-time code sent to this email."
                : "Faculty login is enabled as soon as the account is created."}
            </span>
            <button className="primary" type="submit" disabled={loading}>
              {loading
                ? "Creating account..."
                : `Create ${role === "FACULTY" ? "faculty" : "student"} account`}
            </button>
          </div>
        </form>
      </section>

      {actionError && <div className="error form-message">{actionError}</div>}
      {actionMessage && (
        <div
          className={
            actionMessage.type === "success"
              ? "success-message"
              : "error form-message"
          }
          role="status"
        >
          {actionMessage.text}
        </div>
      )}

      {!isStudentPage && <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>Faculty accounts</h3>
            <p className="muted">Faculty accounts are listed separately from students.</p>
          </div>
          <span className="secure-label">{facultyUsers.length} faculty</span>
        </div>
        {editingFaculty && editForm && (
          <form className="faculty-edit-form" onSubmit={saveFaculty}>
            <div className="panel-heading">
              <div>
                <h3>Edit faculty account</h3>
                <p className="muted">
                  Leave the new password blank to keep the current password.
                </p>
              </div>
            </div>
            <div className="form-grid">
              <label>
                Full name <span className="required-mark">*</span>
                <input
                  name="name"
                  value={editForm.name}
                  onChange={updateEditField}
                  required
                />
              </label>
              <label>
                Email address <span className="required-mark">*</span>
                <input
                  name="email"
                  type="email"
                  value={editForm.email}
                  onChange={updateEditField}
                  required
                />
              </label>
              <label>
                Employee ID <span className="required-mark">*</span>
                <input
                  name="employeeId"
                  value={editForm.employeeId}
                  onChange={updateEditField}
                  required
                />
              </label>
              <label>
                Section <span className="required-mark">*</span>
                <select
                  name="section"
                  value={editForm.section}
                  onChange={updateEditField}
                  required
                >
                  <option value="BCA">BCA</option>
                  <option value="MBA">MBA</option>
                  <option value="BSC">BSC</option>
                </select>
              </label>
              <label>
                New password
                <input
                  name="password"
                  type="password"
                  value={editForm.password}
                  onChange={updateEditField}
                  placeholder="Leave blank to keep current password"
                  autoComplete="new-password"
                  minLength={8}
                />
                <small className="field-hint">
                  If set, the new password replaces the current one.
                </small>
              </label>
            </div>
            <div className="form-actions">
              <span className="muted">
                Section cannot change while subjects or timetable classes are
                assigned.
              </span>
              <div className="edit-actions">
                <button
                  className="ghost"
                  type="button"
                  onClick={() => {
                    setEditingFaculty(null);
                    setEditForm(null);
                    setActionError("");
                  }}
                  disabled={savingEdit}
                >
                  Cancel
                </button>
                <button className="primary" type="submit" disabled={savingEdit}>
                  {savingEdit ? "Saving changes..." : "Save changes"}
                </button>
              </div>
            </div>
          </form>
        )}
        {loadError ? (
          <div className="error">{loadError}</div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Section</th>
                  <th>Employee ID</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {facultyUsers.map((user) => (
                  <tr key={user._id}>
                    <td>{user.name}</td>
                    <td>{user.email}</td>
                    <td>{user.section || "-"}</td>
                    <td>{user.employeeId || "-"}</td>
                    <td>
                      <span
                        className={
                          user.active
                            ? "account-status active"
                            : "account-status inactive"
                        }
                      >
                        {user.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <div className="user-row-actions">
                        <button
                          className="ghost user-edit-button"
                          type="button"
                          onClick={() => startEditingFaculty(user)}
                          disabled={actionLoadingId === user._id}
                        >
                          Edit
                        </button>
                        <button
                          className="ghost user-delete-button"
                          type="button"
                          onClick={() => deleteFaculty(user)}
                          disabled={actionLoadingId === user._id}
                        >
                          {actionLoadingId === user._id ? "Deleting..." : "Delete"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!facultyUsers.length && (
                  <tr>
                    <td colSpan="6" className="empty-state">
                      No faculty accounts found yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>}

      {isStudentPage && <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>Student accounts by section</h3>
            <p className="muted">
              Choose BCA, MBA, or BSC to view, edit, or delete students in that section.
            </p>
          </div>
          <span className="secure-label">{studentUsers.length} students</span>
        </div>

        <div className="student-section-tabs" role="tablist" aria-label="Student section">
          {["BCA", "MBA", "BSC"].map((section) => {
            const count = studentUsers.filter(
              (student) => student.section === section,
            ).length;
            return (
              <button
                key={section}
                type="button"
                className={
                  studentSection === section
                    ? "student-section-tab active"
                    : "student-section-tab"
                }
                onClick={() => {
                  setStudentSection(section);
                  setStudentYear("ALL");
                  setStudentSemester("ALL");
                }}
                role="tab"
                aria-selected={studentSection === section}
              >
                {section} <span>{count}</span>
              </button>
            );
          })}
        </div>

        <div className="student-list-filters">
          <label className="student-list-filter">
            <span>Year</span>
            <select
              value={studentYear}
              onChange={(event) => {
                setStudentYear(event.target.value);
                setStudentSemester("ALL");
              }}
            >
              <option value="ALL">All years</option>
              {studentYears.map((year) => (
                <option key={year} value={year}>
                  Year {year}
                </option>
              ))}
            </select>
          </label>
          <label className="student-list-filter">
            <span>Semester</span>
            <select
              value={studentSemester}
              onChange={(event) => setStudentSemester(event.target.value)}
            >
              <option value="ALL">All semesters</option>
              {studentSemesters.map((semester) => (
                <option key={semester} value={semester}>
                  Semester {semester}
                </option>
              ))}
            </select>
          </label>
          <label className="student-list-filter">
            <span>Enrollment number</span>
            <select
              value={enrollmentSort}
              onChange={(event) => setEnrollmentSort(event.target.value)}
            >
              <option value="asc">Ascending (01, 02, 03)</option>
              <option value="desc">Descending (03, 02, 01)</option>
            </select>
          </label>
        </div>

        {editingStudent && editForm && (
          <form className="faculty-edit-form" onSubmit={saveStudent}>
            <div className="panel-heading">
              <div>
                <h3>Edit student account</h3>
                <p className="muted">
                  Leave the new password blank to keep the current password.
                  Changing the email invalidates any pending verification code.
                </p>
              </div>
            </div>
            <div className="form-grid">
              <label>
                Full name <span className="required-mark">*</span>
                <input
                  name="name"
                  value={editForm.name}
                  onChange={updateEditField}
                  required
                />
              </label>
              <label>
                Email address <span className="required-mark">*</span>
                <input
                  name="email"
                  type="email"
                  value={editForm.email}
                  onChange={updateEditField}
                  required
                />
              </label>
              <label>
                Enrollment number <span className="required-mark">*</span>
                <input
                  name="enrollmentNo"
                  value={editForm.enrollmentNo}
                  onChange={updateEditField}
                  required
                />
              </label>
              <label>
                Section <span className="required-mark">*</span>
                <select
                  name="section"
                  value={editForm.section}
                  onChange={updateEditField}
                  required
                >
                  <option value="BCA">BCA</option>
                  <option value="MBA">MBA</option>
                  <option value="BSC">BSC</option>
                </select>
              </label>
              <label>
                Stream
                <input
                  name="stream"
                  value={editForm.stream}
                  onChange={updateEditField}
                />
              </label>
              <label>
                Year
                <input
                  name="year"
                  type="number"
                  min="1"
                  value={editForm.year}
                  onChange={updateEditField}
                />
              </label>
              <label>
                Semester
                <input
                  name="semester"
                  type="number"
                  min="1"
                  value={editForm.semester}
                  onChange={updateEditField}
                />
              </label>
              <label>
                Division
                <input
                  name="division"
                  value={editForm.division}
                  onChange={updateEditField}
                />
              </label>
              <label>
                Mobile number
                <input
                  name="mobile"
                  type="tel"
                  value={editForm.mobile}
                  onChange={updateEditField}
                />
              </label>
              <label>
                New password
                <input
                  name="password"
                  type="password"
                  value={editForm.password}
                  onChange={updateEditField}
                  placeholder="Leave blank to keep current password"
                  autoComplete="new-password"
                  minLength={8}
                />
              </label>
            </div>
            <div className="form-actions">
              <span className="muted">
                Changing section moves the student to that section's list.
              </span>
              <div className="edit-actions">
                <button
                  className="ghost"
                  type="button"
                  onClick={() => {
                    setEditingStudent(null);
                    setEditForm(null);
                    setActionError("");
                  }}
                  disabled={savingEdit}
                >
                  Cancel
                </button>
                <button className="primary" type="submit" disabled={savingEdit}>
                  {savingEdit ? "Saving changes..." : "Save changes"}
                </button>
              </div>
            </div>
          </form>
        )}

        {loadError ? (
          <div className="error">{loadError}</div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Enrollment number</th>
                  <th>Year / Semester</th>
                  <th>Division</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSectionStudents.map((student) => (
                  <tr key={student._id}>
                    <td>{student.name}</td>
                    <td>{student.email}</td>
                    <td>{student.enrollmentNo || "-"}</td>
                    <td>
                      {student.year || "-"} / {student.semester || "-"}
                    </td>
                    <td>{student.division || "-"}</td>
                    <td>
                      <span
                        className={
                          student.active
                            ? "account-status active"
                            : "account-status inactive"
                        }
                      >
                        {student.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <div className="user-row-actions">
                        <button
                          className="ghost user-edit-button"
                          type="button"
                          onClick={() => startEditingStudent(student)}
                          disabled={actionLoadingId === student._id}
                        >
                          Edit
                        </button>
                        <button
                          className="ghost user-delete-button"
                          type="button"
                          onClick={() => deleteStudent(student)}
                          disabled={actionLoadingId === student._id}
                        >
                          {actionLoadingId === student._id ? "Deleting..." : "Delete"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!filteredSectionStudents.length && (
                  <tr>
                    <td colSpan="7" className="empty-state">
                      No {studentSection} students match these filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>}
    </Layout>
  );
}

export default AdminUsers;
