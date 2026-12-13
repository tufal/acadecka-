// Stores section/semester course assignments that connect admins, faculty ownership, and student course summaries.
const mongoose = require("mongoose");
const SubjectSchema = new mongoose.Schema({
  code: { type: String, unique: true },
  name: String,
  section: { type: String, enum: ["BCA", "MBA", "BSC"] },
  semester: { type: Number, min: 1, max: 8, default: 1 },
  facultyId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
});
module.exports = mongoose.model("Subject", SubjectSchema);
