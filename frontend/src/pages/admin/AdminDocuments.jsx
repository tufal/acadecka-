// Lets administrators publish and manage event/exam files served to eligible students by the documents API.
import React, { useEffect, useState } from "react";
import api from "../../api";
import Layout from "../../components/Layout";

const sections = ["ALL", "BCA", "MBA", "BSC"];

// Renders admin document upload, listing, preview, and delete actions.
function AdminDocuments() {
  const [documents, setDocuments] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "EXAM_TIMETABLE",
    section: "ALL",
    facultyId: "",
    year: "ALL",
    semester: "ALL",
    file: null,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  // Loads the event and exam files currently published by administrators.
  async function loadDocuments() {
    const [documentsResponse, usersResponse] = await Promise.all([
      api.get("/admin/documents"),
      api.get("/admin/users"),
    ]);
    setDocuments(documentsResponse.data);
    setFaculty(usersResponse.data.filter((user) => user.role === "FACULTY" && user.active));
  }

  useEffect(() => {
    loadDocuments()
      .catch((err) =>
        setError(err.response?.data?.message || "Unable to load documents."),
      )
      .finally(() => setLoading(false));
  }, []);

  // Updates upload metadata fields as the administrator edits the publishing form.
  function updateForm(event) {
    const { name, value, files } = event.target;
    setForm((current) => ({
      ...current,
      [name]: name === "file" ? files?.[0] || null : value,
      ...(name === "section" ? { facultyId: "" } : {}),
    }));
    setError("");
    setStatus("");
  }

  // Uploads a validated document and its audience metadata to the admin API.
  async function uploadDocument(event) {
    event.preventDefault();
    setError("");
    setStatus("");
    setSaving(true);
    try {
      const body = new FormData();
      body.append("title", form.title);
      body.append("description", form.description);
      body.append("category", form.category);
      body.append("section", form.section);
      body.append("facultyId", form.facultyId);
      body.append("year", form.year);
      body.append("semester", form.semester);
      body.append("file", form.file);
      await api.post("/admin/documents", body);
      await loadDocuments();
      setStatus("Document uploaded and shared with the selected students.");
      setForm({
        title: "",
        description: "",
        category: "EXAM_TIMETABLE",
        section: "ALL",
        facultyId: "",
        year: "ALL",
        semester: "ALL",
        file: null,
      });
      event.target.reset();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to upload this document.");
    } finally {
      setSaving(false);
    }
  }

  // Confirms removal of a published document and its stored file.
  async function deleteDocument(document) {
    if (!window.confirm(`Delete "${document.title}"?`)) return;
    setError("");
    setStatus("");
    try {
      await api.delete(`/admin/documents/${document._id}`);
      setDocuments((current) =>
        current.filter((item) => item._id !== document._id),
      );
      setStatus("Document deleted.");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to delete this document.");
    }
  }

  const availableFaculty = faculty.filter(
    (item) => form.section === "ALL" || item.section === form.section,
  );

  return (
    <Layout title="Events & Documents">
      <section className="panel document-admin-intro">
        <span className="document-kicker">CAMPUS UPDATES</span>
        <h3>Share an event or exam timetable</h3>
        <p className="muted">
          Upload a PDF or image, then target students by section, faculty, year
          and semester. Students see only documents that match their profile.
        </p>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>Upload a document</h3>
            <p>PDF, JPEG, PNG or WebP · maximum file size 10 MB</p>
          </div>
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        {status && <div className="success-message" role="status">{status}</div>}
        <form className="document-upload-form" onSubmit={uploadDocument}>
          <label>
            Document title
            <input
              name="title"
              value={form.title}
              onChange={updateForm}
              maxLength={120}
              placeholder="e.g. Semester 4 examination timetable"
              required
            />
          </label>
          <label>
            Type
            <select name="category" value={form.category} onChange={updateForm}>
              <option value="EXAM_TIMETABLE">Exam timetable</option>
              <option value="EVENT">Event</option>
              <option value="OTHER">Other academic document</option>
            </select>
          </label>
          <label>
            Section
            <select name="section" value={form.section} onChange={updateForm}>
              {sections.map((section) => (
                <option key={section} value={section}>
                  {section === "ALL" ? "All sections" : section}
                </option>
              ))}
            </select>
          </label>
          <label>
            Faculty (optional)
            <select
              name="facultyId"
              value={form.facultyId}
              onChange={updateForm}
            >
              <option value="">All faculty / no faculty filter</option>
              {availableFaculty.map((member) => (
                <option key={member._id} value={member._id}>
                  {member.name} · {member.section || "All sections"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Year
            <select name="year" value={form.year} onChange={updateForm}>
              <option value="ALL">All years</option>
              {[1, 2, 3, 4].map((year) => (
                <option key={year} value={year}>Year {year}</option>
              ))}
            </select>
          </label>
          <label>
            Semester
            <select name="semester" value={form.semester} onChange={updateForm}>
              <option value="ALL">All semesters</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((semester) => (
                <option key={semester} value={semester}>
                  Semester {semester}
                </option>
              ))}
            </select>
          </label>
          <label className="document-description-field">
            Description (optional)
            <textarea
              name="description"
              value={form.description}
              onChange={updateForm}
              maxLength={500}
              rows={3}
              placeholder="Add a short note for students"
            />
          </label>
          <label className="document-file-field">
            Choose PDF or image
            <input
              name="file"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
              onChange={updateForm}
              required
            />
          </label>
          <button className="primary" type="submit" disabled={saving}>
            {saving ? "Uploading..." : "Upload and publish"}
          </button>
        </form>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>Published documents</h3>
            <p>Manage event announcements and student timetables.</p>
          </div>
          <span className="document-count">{documents.length} total</span>
        </div>
        {loading ? (
          <p className="muted">Loading published documents...</p>
        ) : documents.length ? (
          <div className="document-admin-list">
            {documents.map((document) => (
              <article className="document-admin-row" key={document._id}>
                <div className="document-file-icon" aria-hidden="true">
                  {document.mimeType === "application/pdf" ? "PDF" : "IMG"}
                </div>
                <div className="document-admin-details">
                  <strong>{document.title}</strong>
                  <span>
                    {document.category.replace("_", " ")} · {document.section}
                    {document.year ? ` · Year ${document.year}` : ""}
                    {document.semester ? ` · Semester ${document.semester}` : ""}
                    {document.facultyId?.name
                      ? ` · ${document.facultyId.name}`
                      : ""}
                  </span>
                </div>
                <button
                  className="document-delete-button"
                  type="button"
                  onClick={() => deleteDocument(document)}
                >
                  Delete
                </button>
              </article>
            ))}
          </div>
        ) : (
          <p className="muted">No documents have been published yet.</p>
        )}
      </section>
    </Layout>
  );
}

export default AdminDocuments;
