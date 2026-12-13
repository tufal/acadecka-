// Parses selected Excel workbooks in the browser and submits validated import rows to admin APIs.
import React, { useRef, useState } from "react";
import * as XLSX from "xlsx";
import api from "../../api";
import Layout from "../../components/Layout";

// Renders spreadsheet import type selection, preview, validation, and upload status.
function AdminImport() {
  const fileInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [type, setType] = useState("students");
  const [updateExisting, setUpdateExisting] = useState(true);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);

  const columns = {
    students: [
      "enrollmentNo",
      "name",
      "email",
      "section",
      "year",
      "semester",
      "stream",
      "division",
      "mobile",
    ],
    faculty: ["employeeId", "name", "email", "section", "password"],
    marks: ["enrollmentNo", "examName", "subjectCode", "marks", "maxMarks"],
    timetable: [
      "section",
      "semester",
      "day",
      "subjectCode",
      "facultyEmployeeId",
      "startTime",
      "endTime",
      "room",
    ],
  };

  // Checks the selected workbook and updates the preview/import state.
  function handleFileSelection(nextFile) {
    if (!nextFile) return;
    if (!nextFile.name.toLowerCase().endsWith(".xlsx")) {
      setError("Only .xlsx Excel files are supported.");
      setFile(null);
      return;
    }
    if (nextFile.size > 5 * 1024 * 1024) {
      setError("The file must be 5 MB or smaller.");
      setFile(null);
      return;
    }
    setError("");
    setMsg("");
    setFile(nextFile);
  }

  // Downloads the spreadsheet template matching the selected import type.
  async function downloadTemplate() {
    try {
      const templateColumns = columns[type] || [];
      const templateRows = {
        students: [
          ["2023001", "Aarav Patel", "aarav@example.com", "BCA", "1", "1", "CS", "A", "+919876543210"],
        ],
        faculty: [["FAC-1001", "Aarav Patel", "aarav@example.com", "BCA", ""]],
        marks: [["2023001", "Midterm", "CS101", "78", "100"]],
        timetable: [
          ["BCA", "1", "Monday", "CS101", "FAC-1001", "09:00", "10:00", "Room-101"],
        ],
      };

      const workbook = XLSX.utils.book_new();
      const sheetData = [templateColumns, ...(templateRows[type] || [])];
      const worksheet = XLSX.utils.aoa_to_sheet(sheetData);

      worksheet["!cols"] = templateColumns.map((column) => ({
        wch: Math.max(column.length + 2, 16),
      }));

      XLSX.utils.book_append_sheet(workbook, worksheet, "Template");
      XLSX.writeFile(workbook, `${type}-template.xlsx`);
      setMsg(`Downloaded ${type} template.`);
      setError("");
    } catch (error) {
      console.error("Template download failed:", error);
      setError("Unable to download the Excel template.");
    }
  }

  // Uploads the chosen workbook to the matching backend bulk-import endpoint.
  async function upload() {
    if (!file) {
      setError("Choose an Excel file to upload.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("updateExisting", String(updateExisting));
    setError("");
    setMsg("");
    setLoading(true);
    try {
      const response = await api.post(`/admin/${type}/import`, formData);
      setMsg(JSON.stringify(response.data, null, 2));
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Import failed. Check the file and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Layout title="Bulk Excel Import">
      <section className="panel bulk-import-panel">
        <div className="bulk-import-hero">
          <div>
            <span className="bulk-import-eyebrow">BULK UPLOAD</span>
            <h3>Import or update records in one go</h3>
            <p>
              Upload an Excel sheet to add or update student, faculty, marks,
              or timetable records.
            </p>
          </div>
            <div className="bulk-import-badge">
              {type === "students"
                ? "Students"
                : type === "faculty"
                  ? "Faculty"
                  : type === "marks"
                    ? "Marks"
                    : "Timetable"}
            </div>
        </div>

        <div className="bulk-import-grid">
          <div className="bulk-import-form">
            <label className="bulk-import-field">
              <span>Import type</span>
              <select
                value={type}
                onChange={(event) => {
                  setType(event.target.value);
                  setMsg("");
                  setError("");
                  setFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
              >
                <option value="students">Students</option>
                <option value="faculty">Faculty</option>
                <option value="marks">Marks</option>
                <option value="timetable">Timetable</option>
              </select>
            </label>

            <label className="bulk-import-field">
              <span>Import behavior</span>
              <select
                value={updateExisting ? "update" : "create"}
                onChange={(event) =>
                  setUpdateExisting(event.target.value === "update")
                }
              >
                <option value="update">Add new and update matching records</option>
                <option value="create">Add new only; skip existing records</option>
              </select>
            </label>

            <div
              className={`bulk-upload-dropzone ${dragging ? "dragging" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                const droppedFile = event.dataTransfer.files?.[0] || null;
                handleFileSelection(droppedFile);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                hidden
                onChange={(event) => {
                  handleFileSelection(event.target.files?.[0] || null);
                }}
              />
              <div className="bulk-upload-icon" aria-hidden="true">
                ↥
              </div>
              <strong>{file ? "File selected" : "Drop Excel file here"}</strong>
              <small>
                {file ? file.name : "Supported format: .xlsx • up to 5 MB"}
              </small>
            </div>

            {file && (
              <div className="bulk-selected-file">
                <span>{file.name}</span>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    setFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                >
                  Remove
                </button>
              </div>
            )}

            <div className="bulk-import-actions">
              <button type="button" className="primary bulk-import-submit" onClick={upload} disabled={loading}>
                {loading ? "Uploading..." : `${updateExisting ? "Import / update" : "Import"} ${type}`}
              </button>
              <button type="button" className="ghost bulk-import-template" onClick={downloadTemplate}>
                Download template
              </button>
            </div>

            {error && <p className="error">{error}</p>}
            {msg && <pre className="bulk-import-response">{msg}</pre>}
          </div>

          <aside className="bulk-import-info">
            <div className="bulk-info-card">
              <span className="bulk-info-label">Required columns</span>
              <ul>
                {columns[type].map((column) => (
                  <li key={column}>{column}</li>
                ))}
              </ul>
            </div>
            <div className="bulk-info-card">
              <span className="bulk-info-label">Import tips</span>
              <ul>
                <li>Use the first row for column names.</li>
                <li>Keep section values like BCA, MBA, or BSC.</li>
                <li>
                  {type === "students"
                    ? "Existing students match by enrollmentNo. New students receive the default password based on their enrollment number."
                    : type === "faculty"
                      ? "Existing faculty match by employeeId. Password is required for new accounts; leave it blank to keep an existing password."
                      : type === "marks"
                        ? "Marks match by enrollmentNo, examName, and subjectCode."
                        : "Timetable entries match by section, semester, day, and subjectCode; time conflicts are checked."}
                </li>
                {updateExisting && (
                  <li>Matching records will be updated; blank optional fields are left unchanged where applicable.</li>
                )}
              </ul>
            </div>
          </aside>
        </div>
      </section>
    </Layout>
  );
}

export default AdminImport;
