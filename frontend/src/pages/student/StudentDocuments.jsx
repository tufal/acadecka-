// Lists eligible event/exam documents and fetches protected file previews from the student documents API.
import React, { useEffect, useState } from "react";
import api from "../../api";
import Layout from "../../components/Layout";

// Loads eligible event/timetable files and manages preview state for selected documents.
function StudentDocuments() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const [opening, setOpening] = useState("");

  useEffect(() => {
    api
      .get("/student/documents")
      .then((response) => setDocuments(response.data))
      .catch((err) =>
        setError(err.response?.data?.message || "Unable to load documents."),
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(
    () => () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );

  // Fetches the protected file as a blob and opens it in the document preview.
  async function openDocument(document) {
    setError("");
    setOpening(document._id);
    try {
      const response = await api.get(
        `/student/documents/${document._id}/file`,
        { responseType: "blob" },
      );
      setPreview({
        ...document,
        url: URL.createObjectURL(response.data),
      });
    } catch (err) {
      setError(err.response?.data?.message || "Unable to open this document.");
    } finally {
      setOpening("");
    }
  }

  // Closes the preview and releases its object URL through the cleanup effect.
  function closePreview() {
    setPreview(null);
  }

  return (
    <Layout title="Events & Timetables">
      <section className="document-student-hero">
        <div className="document-hero-orbit" aria-hidden="true" />
        <span className="document-kicker">YOUR CAMPUS, IN ONE PLACE</span>
        <h1>Events & exam updates</h1>
        <p>Official PDFs and images shared with your section and semester.</p>
        <span className="document-hero-mark" aria-hidden="true">✦</span>
      </section>

      {error && <div className="error" role="alert">{error}</div>}
      {loading ? (
        <section className="panel"><p className="muted">Loading your documents...</p></section>
      ) : documents.length ? (
        <section className="document-student-grid" aria-label="Published documents">
          {documents.map((document, index) => (
            <article
              className="document-student-card"
              key={document._id}
              style={{ "--document-index": index }}
            >
              <div className={`document-card-art ${document.mimeType === "application/pdf" ? "document-card-pdf" : "document-card-image"}`}>
                <span className="document-card-type">
                  {document.mimeType === "application/pdf" ? "PDF" : "PHOTO"}
                </span>
                <span className="document-card-symbol" aria-hidden="true">
                  {document.mimeType === "application/pdf" ? "▤" : "▧"}
                </span>
                <span className="document-card-sparkle" aria-hidden="true">✦</span>
              </div>
              <div className="document-card-content">
                <span className="document-category">
                  {document.category.replace("_", " ")}
                </span>
                <h3>{document.title}</h3>
                {document.description && <p>{document.description}</p>}
                <small>
                  {new Date(document.createdAt).toLocaleDateString()} ·{" "}
                  {document.section === "ALL" ? "All sections" : document.section}
                  {document.semester ? ` · Semester ${document.semester}` : ""}
                </small>
                <button
                  type="button"
                  className="document-open-button"
                  onClick={() => openDocument(document)}
                  disabled={opening === document._id}
                >
                  {opening === document._id ? "Opening..." : "View document"}
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <section className="panel document-empty-state">
          <span aria-hidden="true">▤</span>
          <h3>No documents shared with you yet</h3>
          <p className="muted">New events and timetables will appear here.</p>
        </section>
      )}

      {preview && (
        <div
          className="document-preview-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closePreview();
          }}
        >
          <section
            className="document-preview-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="document-preview-title"
          >
            <header className="document-preview-heading">
              <div>
                <span className="document-kicker">{preview.category.replace("_", " ")}</span>
                <h2 id="document-preview-title">{preview.title}</h2>
              </div>
              <button
                type="button"
                onClick={closePreview}
                aria-label="Close document preview"
              >
                ×
              </button>
            </header>
            <div className="document-preview-body">
              {preview.mimeType === "application/pdf" ? (
                <iframe title={preview.title} src={preview.url} />
              ) : (
                <img src={preview.url} alt={preview.title} />
              )}
            </div>
            <a
              className="document-download-button"
              href={preview.url}
              download={preview.originalName}
            >
              Download file
            </a>
          </section>
        </div>
      )}
    </Layout>
  );
}

export default StudentDocuments;
