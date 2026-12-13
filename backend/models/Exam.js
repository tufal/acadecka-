// Stores exam definitions that admin routes connect to student marks and result displays.
const mongoose = require("mongoose");
const ExamSchema = new mongoose.Schema(
  {
    name: String,
    section: String,
    date: Date,
  },
  { timestamps: true },
);
module.exports = mongoose.model("Exam", ExamSchema);
