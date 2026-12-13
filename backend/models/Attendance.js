// Stores one student's present/absent status for one scheduled lecture; faculty writes it and student/faculty summaries count it.
const mongoose = require("mongoose");
const AttendanceSchema = new mongoose.Schema(
  {
    date: { type: Date, required: true },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      required: true,
    },
    timetableId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Timetable",
    },
    facultyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    section: String,
    status: { type: String, enum: ["PRESENT", "ABSENT"], required: true },
    lectureTime: String,
  },
  { timestamps: true },
);
AttendanceSchema.index(
  { date: 1, studentId: 1, subjectId: 1, timetableId: 1 },
  { unique: true },
);
module.exports = mongoose.model("Attendance", AttendanceSchema);
