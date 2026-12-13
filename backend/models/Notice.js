// Stores section-targeted campus notices published by admins and read by student dashboard routes.
const mongoose = require("mongoose");
const NoticeSchema = new mongoose.Schema(
  {
    title: String,
    message: String,
    audience: {
      type: String,
      enum: ["ALL", "BCA", "MBA", "BSC"],
      default: "ALL",
    },
  },
  { timestamps: true },
);
module.exports = mongoose.model("Notice", NoticeSchema);
