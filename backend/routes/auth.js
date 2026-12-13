// Public authentication endpoints issue sessions and handle login verification and account recovery.
const router = require("express").Router();
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const User = require("../models/User");

const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const LOGIN_MAX_ATTEMPTS = 6;
const LOGIN_LOCK_MS = 15 * 60 * 1000;

// Attaches an HTTP status to authentication failures for consistent API error responses.
function createAuthError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// Signs a short-lived JWT and returns the safe account fields needed by the frontend session.
function createSession(user, res) {
  const token = jwt.sign(
    { id: user._id.toString(), role: user.role, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: "2h" },
  );
  return res.json({
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      enrollmentNo: user.enrollmentNo,
      employeeId: user.employeeId,
      section: user.section,
      year: user.year,
      semester: user.semester,
    },
  });
}

// Protects one-time codes in the database using a server-secret HMAC.
function hashOtp(otp) {
  return crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(otp)
    .digest("hex");
}

// Creates, stores, and emails the expiring code required for student sign-in.
async function emailStudentOtp(user) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  const port = Number(SMTP_PORT);
  if (
    !SMTP_HOST?.trim() ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !SMTP_USER?.trim() ||
    !SMTP_PASS ||
    !SMTP_FROM?.trim()
  )
    throw createAuthError(
      503,
      "Student email verification is not configured. Contact the administrator.",
    );

  const otp = crypto.randomInt(100000, 1000000).toString();
  user.studentOtpHash = hashOtp(otp);
  user.studentOtpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
  user.studentOtpAttempts = 0;
  await user.save();

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });

  try {
    await transporter.sendMail({
      from: SMTP_FROM,
      to: user.email,
      subject: "Your Acadexa student login code",
      text: `Your Acadexa student login verification code is ${otp}. It expires in 10 minutes.`,
    });
  } catch (error) {
    user.studentOtpHash = undefined;
    user.studentOtpExpiresAt = undefined;
    user.studentOtpAttempts = undefined;
    await user.save();
    console.error("Student OTP email delivery failed:", error);
    throw createAuthError(
      502,
      "Unable to send the verification email. Please try again or contact the administrator.",
    );
  }
}

// Creates, stores, and emails the separate expiring code used for password recovery.
async function emailStudentPasswordResetOtp(user) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  const port = Number(SMTP_PORT);
  if (
    !SMTP_HOST?.trim() ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !SMTP_USER?.trim() ||
    !SMTP_PASS ||
    !SMTP_FROM?.trim()
  )
    throw createAuthError(
      503,
      "Student email verification is not configured. Contact the administrator.",
    );

  const otp = crypto.randomInt(100000, 1000000).toString();
  user.passwordResetOtpHash = hashOtp(otp);
  user.passwordResetOtpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
  user.passwordResetOtpAttempts = 0;
  await user.save();

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });

  try {
    await transporter.sendMail({
      from: SMTP_FROM,
      to: user.email,
      subject: "Your Acadexa password reset code",
      text: `Your Acadexa student password reset code is ${otp}. It expires in 10 minutes.`,
    });
  } catch (error) {
    user.passwordResetOtpHash = undefined;
    user.passwordResetOtpExpiresAt = undefined;
    user.passwordResetOtpAttempts = undefined;
    await user.save();
    console.error("Student password reset email delivery failed:", error);
    throw createAuthError(
      502,
      "Unable to send the verification email. Please try again or contact the administrator.",
    );
  }
}

// Checks credentials, tracks failed attempts, applies temporary lockout, and returns the active account.
async function verifyCredentials(email, password) {
  if (
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    !password
  )
    throw createAuthError(400, "Email and password are required");

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
    active: true,
  }).select("+failedLoginAttempts +loginBlockedUntil");
  if (user?.loginBlockedUntil && user.loginBlockedUntil.getTime() > Date.now())
    throw createAuthError(
      429,
      "Too many incorrect password attempts. Try again in 15 minutes.",
    );
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    if (user) {
      const now = new Date();
      const blockUntil = new Date(Date.now() + LOGIN_LOCK_MS);
      const updatedUser = await User.findOneAndUpdate(
        {
          _id: user._id,
          active: true,
          $or: [
            { loginBlockedUntil: { $exists: false } },
            { loginBlockedUntil: null },
            { loginBlockedUntil: { $lte: now } },
          ],
        },
        [
          {
            $set: {
              failedLoginAttempts: {
                $cond: [
                  {
                    $and: [
                      {
                        $ne: [{ $ifNull: ["$loginBlockedUntil", null] }, null],
                      },
                      { $lte: ["$loginBlockedUntil", now] },
                    ],
                  },
                  1,
                  { $add: [{ $ifNull: ["$failedLoginAttempts", 0] }, 1] },
                ],
              },
            },
          },
          {
            $set: {
              loginBlockedUntil: {
                $cond: [
                  { $gte: ["$failedLoginAttempts", LOGIN_MAX_ATTEMPTS] },
                  blockUntil,
                  null,
                ],
              },
            },
          },
        ],
        { new: true },
      ).select("+failedLoginAttempts +loginBlockedUntil");
      if (!updatedUser || updatedUser.loginBlockedUntil) {
        throw createAuthError(
          429,
          "Too many incorrect password attempts. Try again in 15 minutes.",
        );
      }
    }
    throw createAuthError(401, "Invalid login details");
  }

  const now = new Date();
  const authenticatedUser = await User.findOneAndUpdate(
    {
      _id: user._id,
      active: true,
      $or: [
        { loginBlockedUntil: { $exists: false } },
        { loginBlockedUntil: null },
        { loginBlockedUntil: { $lte: now } },
      ],
    },
    {
      $set: { failedLoginAttempts: 0 },
      $unset: { loginBlockedUntil: 1 },
    },
    { new: true },
  );
  if (!authenticatedUser)
    throw createAuthError(
      429,
      "Too many incorrect password attempts. Try again in 15 minutes.",
    );
  return authenticatedUser;
}

// Authenticates a user and either completes a session or starts student email verification.
router.post("/login", async (req, res) => {
  try {
    const user = await verifyCredentials(req.body.email, req.body.password);
    if (user.role === "STUDENT") {
      await emailStudentOtp(user);
      return res.json({
        requiresOtp: true,
        message: "A verification code was sent to your registered email.",
      });
    }
    return createSession(user, res);
  } catch (error) {
    if (error.statusCode) {
      if (error.statusCode >= 500) console.error("Login failed:", error);
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error("Login failed:", error);
    return res.status(500).json({ message: "Login failed" });
  }
});

// Verifies a student's login code and issues the signed-in session.
router.post("/verify-student-otp", async (req, res) => {
  try {
    const { email, otp } = req.body;
    if (
      typeof email !== "string" ||
      !email.trim() ||
      typeof otp !== "string" ||
      !/^\d{6}$/.test(otp)
    )
      throw createAuthError(400, "Enter the six-digit verification code");

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
      role: "STUDENT",
      active: true,
    }).select("+studentOtpHash +studentOtpExpiresAt +studentOtpAttempts");
    if (!user || !user.studentOtpHash)
      throw createAuthError(401, "The verification code is invalid or expired");

    if (user.studentOtpAttempts >= OTP_MAX_ATTEMPTS)
      throw createAuthError(
        429,
        "Too many incorrect codes. Sign in again to request a new code.",
      );

    if (
      !user.studentOtpExpiresAt ||
      user.studentOtpExpiresAt.getTime() <= Date.now()
    )
      throw createAuthError(401, "The verification code is invalid or expired");

    const expected = Buffer.from(user.studentOtpHash, "hex");
    const actual = Buffer.from(hashOtp(otp), "hex");
    if (
      expected.length !== actual.length ||
      !crypto.timingSafeEqual(expected, actual)
    ) {
      const updatedUser = await User.findOneAndUpdate(
        {
          _id: user._id,
          studentOtpHash: user.studentOtpHash,
          studentOtpExpiresAt: { $gt: new Date() },
          studentOtpAttempts: { $lt: OTP_MAX_ATTEMPTS },
        },
        { $inc: { studentOtpAttempts: 1 } },
        { new: true },
      ).select("+studentOtpAttempts");
      if (!updatedUser)
        throw createAuthError(
          401,
          "The verification code is invalid or expired",
        );

      const lockedOut = updatedUser.studentOtpAttempts >= OTP_MAX_ATTEMPTS;
      throw createAuthError(
        lockedOut ? 429 : 401,
        lockedOut
          ? "Too many incorrect codes. Sign in again to request a new code."
          : "The verification code is incorrect",
      );
    }

    const verifiedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        studentOtpHash: user.studentOtpHash,
        studentOtpExpiresAt: { $gt: new Date() },
        studentOtpAttempts: { $lt: OTP_MAX_ATTEMPTS },
      },
      {
        $unset: {
          studentOtpHash: 1,
          studentOtpExpiresAt: 1,
          studentOtpAttempts: 1,
        },
      },
      { new: true },
    );
    if (!verifiedUser)
      throw createAuthError(401, "The verification code is invalid or expired");
    return createSession(verifiedUser, res);
  } catch (error) {
    if (error.statusCode) {
      if (error.statusCode >= 500)
        console.error("Student OTP verification failed:", error);
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error("Student OTP verification failed:", error);
    return res.status(500).json({ message: "Unable to verify student login" });
  }
});

// Starts student account recovery by emailing a short-lived password-reset code.
router.post("/student-password/request-reset", async (req, res) => {
  try {
    const { email } = req.body;
    if (
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    )
      throw createAuthError(400, "Enter a valid email address");

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
      role: "STUDENT",
      active: true,
    }).select(
      "+passwordResetOtpHash +passwordResetOtpExpiresAt +passwordResetOtpAttempts",
    );
    if (user) await emailStudentPasswordResetOtp(user);

    return res.json({
      message:
        "If an active student account exists for this email, a password reset code has been sent.",
    });
  } catch (error) {
    if (error.statusCode) {
      if (error.statusCode >= 500)
        console.error("Student password reset code request failed:", error);
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error("Student password reset code request failed:", error);
    return res
      .status(500)
      .json({ message: "Unable to send the password reset code" });
  }
});

// Validates the reset code and stores a newly hashed student password.
router.post("/student-password/reset", async (req, res) => {
  try {
    const { email, otp, password } = req.body;
    if (
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof otp !== "string" ||
      !/^\d{6}$/.test(otp) ||
      typeof password !== "string" ||
      password.length < 8
    )
      throw createAuthError(
        400,
        "Enter a valid email, six-digit code, and password of at least 8 characters",
      );

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
      role: "STUDENT",
      active: true,
    }).select(
      "+passwordResetOtpHash +passwordResetOtpExpiresAt +passwordResetOtpAttempts",
    );
    if (!user || !user.passwordResetOtpHash)
      throw createAuthError(401, "The verification code is invalid or expired");

    if (user.passwordResetOtpAttempts >= OTP_MAX_ATTEMPTS)
      throw createAuthError(
        429,
        "Too many incorrect codes. Request a new password reset code.",
      );

    if (
      !user.passwordResetOtpExpiresAt ||
      user.passwordResetOtpExpiresAt.getTime() <= Date.now()
    )
      throw createAuthError(401, "The verification code is invalid or expired");

    const expected = Buffer.from(user.passwordResetOtpHash, "hex");
    const actual = Buffer.from(hashOtp(otp), "hex");
    if (
      expected.length !== actual.length ||
      !crypto.timingSafeEqual(expected, actual)
    ) {
      const updatedUser = await User.findOneAndUpdate(
        {
          _id: user._id,
          passwordResetOtpHash: user.passwordResetOtpHash,
          passwordResetOtpExpiresAt: { $gt: new Date() },
          passwordResetOtpAttempts: { $lt: OTP_MAX_ATTEMPTS },
        },
        { $inc: { passwordResetOtpAttempts: 1 } },
        { new: true },
      ).select("+passwordResetOtpAttempts");
      if (!updatedUser)
        throw createAuthError(
          401,
          "The verification code is invalid or expired",
        );

      const lockedOut =
        updatedUser.passwordResetOtpAttempts >= OTP_MAX_ATTEMPTS;
      throw createAuthError(
        lockedOut ? 429 : 401,
        lockedOut
          ? "Too many incorrect codes. Request a new password reset code."
          : "The verification code is incorrect",
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        passwordResetOtpHash: user.passwordResetOtpHash,
        passwordResetOtpExpiresAt: { $gt: new Date() },
        passwordResetOtpAttempts: { $lt: OTP_MAX_ATTEMPTS },
      },
      {
        $set: { passwordHash, failedLoginAttempts: 0 },
        $unset: {
          studentOtpHash: 1,
          studentOtpExpiresAt: 1,
          studentOtpAttempts: 1,
          passwordResetOtpHash: 1,
          passwordResetOtpExpiresAt: 1,
          passwordResetOtpAttempts: 1,
          loginBlockedUntil: 1,
        },
      },
      { new: true },
    );
    if (!updatedUser)
      throw createAuthError(401, "The verification code is invalid or expired");

    return res.json({ message: "Student password updated successfully" });
  } catch (error) {
    if (error.statusCode) {
      if (error.statusCode >= 500)
        console.error("Student password reset failed:", error);
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error("Student password reset failed:", error);
    return res
      .status(500)
      .json({ message: "Unable to reset the student password" });
  }
});

module.exports = router;
