// Stores account identity, role, academic placement, and authentication state used across all protected API routes.
const mongoose = require("mongoose");

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ["ADMIN", "FACULTY", "STUDENT"],
      required: true,
    },
    enrollmentNo: { type: String, unique: true, sparse: true },
    employeeId: { type: String, unique: true, sparse: true },
    section: { type: String, enum: ["BCA", "MBA", "BSC"] },
    stream: String,
    year: Number,
    semester: Number,
    division: String,
    mobile: String,
    active: { type: Boolean, default: true },
    studentOtpHash: { type: String, select: false },
    studentOtpExpiresAt: { type: Date, select: false },
    studentOtpAttempts: { type: Number, select: false },
    passwordResetOtpHash: { type: String, select: false },
    passwordResetOtpExpiresAt: { type: Date, select: false },
    passwordResetOtpAttempts: { type: Number, select: false },
    failedLoginAttempts: { type: Number, select: false, default: 0 },
    loginBlockedUntil: { type: Date, select: false },
  },
  { timestamps: true },
);

module.exports = mongoose.model("User", UserSchema);
