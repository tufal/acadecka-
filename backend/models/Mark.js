// Stores student exam scores imported or entered by admins and returned to student result pages.
const mongoose = require("mongoose");
const MarkSchema = new mongoose.Schema({
  examId: { type: mongoose.Schema.Types.ObjectId, ref: "Exam" },
  examName: String,
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  enrollmentNo: String,
  subjectId: { type: mongoose.Schema.Types.ObjectId, ref: "Subject" },
  subjectCode: String,
  marks: Number,
  maxMarks: Number,
});
MarkSchema.index(
  { examName: 1, studentId: 1, subjectCode: 1 },
  { unique: true },
);
module.exports = mongoose.model("Mark", MarkSchema);
