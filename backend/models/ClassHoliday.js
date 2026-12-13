// Stores faculty-declared cancelled lectures so attendance APIs can exclude that class date.
const mongoose = require("mongoose");

const ClassHolidaySchema = new mongoose.Schema({
  date: { type: Date, required: true },
  timetableId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Timetable",
    required: true,
  },
  facultyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  section: { type: String, required: true },
});

ClassHolidaySchema.index({ date: 1, timetableId: 1 }, { unique: true });

module.exports = mongoose.model("ClassHoliday", ClassHolidaySchema);
