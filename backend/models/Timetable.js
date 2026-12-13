// Stores weekly class slots used by admin schedule editing, faculty attendance selection, and student timetable views.
const mongoose = require("mongoose");
const TimetableSchema = new mongoose.Schema({
  section: { type: String, enum: ["BCA", "MBA", "BSC"], required: true },
  semester: { type: Number, min: 1, max: 8, default: 1 },
  day: { type: String, required: true },
  subjectId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Subject",
    required: true,
  },
  facultyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  startTime: String,
  endTime: String,
  room: String,
});
module.exports = mongoose.model("Timetable", TimetableSchema);
