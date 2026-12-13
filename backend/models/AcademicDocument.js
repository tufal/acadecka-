// Stores uploaded event/exam file metadata used by admin publishing and student-access checks.
const mongoose = require("mongoose");

const AcademicDocumentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    category: {
      type: String,
      enum: ["EVENT", "EXAM_TIMETABLE", "OTHER"],
      required: true,
    },
    section: {
      type: String,
      enum: ["ALL", "BCA", "MBA", "BSC"],
      default: "ALL",
    },
    year: { type: Number, min: 1, max: 4, default: null },
    semester: { type: Number, min: 1, max: 8, default: null },
    facultyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    fileName: { type: String, required: true },
    mimeType: {
      type: String,
      enum: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
      required: true,
    },
    originalName: { type: String, required: true },
  },
  { timestamps: true },
);

module.exports = mongoose.model("AcademicDocument", AcademicDocumentSchema);
