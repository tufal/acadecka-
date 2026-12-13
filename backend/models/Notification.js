// Stores per-student alerts shown on the student dashboard/notifications page and managed by student API routes.
const mongoose = require("mongoose");
const NotificationSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      enum: ["ATTENDANCE", "EXAM", "RESULT", "NOTICE", "GENERAL"],
      default: "GENERAL",
    },
    title: String,
    message: String,
    read: { type: Boolean, default: false },
  },
  { timestamps: true },
);
module.exports = mongoose.model("Notification", NotificationSchema);
