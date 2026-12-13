// Admin-only APIs manage accounts, academic setup, imports, marks, notices, notifications, and published documents.
const router = require("express").Router();
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const ExcelJS = require("exceljs");
const fs = require("fs");
const multer = require("multer");
const mongoose = require("mongoose");
const path = require("path");
const { auth, allow } = require("../middleware/auth");
const User = require("../models/User");
const Subject = require("../models/Subject");
const Attendance = require("../models/Attendance");
const Mark = require("../models/Mark");
const Notice = require("../models/Notice");
const Notification = require("../models/Notification");
const Timetable = require("../models/Timetable");
const AcademicDocument = require("../models/AcademicDocument");

const sections = ["BCA", "MBA", "BSC"];
const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
];

// Validates email values before account create/update and spreadsheet imports.
function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

// Checks that timetable import times use the backend's HH:mm format.
function isValidTime(value) {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

// Identifies MongoDB unique-index conflicts so account routes can return a clear 409 response.
function isDuplicateKeyError(error) {
  return error?.code === 11000;
}

// Forwards rejected async route handlers to Express's shared error middleware.
function asyncRoute(handler) {
  return (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});
const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});
const documentDirectory = path.join(__dirname, "..", "uploads", "documents");
const documentTypes = {
  "application/pdf": { extension: ".pdf", signature: (buffer) => buffer.subarray(0, 5).toString() === "%PDF-" },
  "image/jpeg": { extension: ".jpg", signature: (buffer) => buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
  "image/png": { extension: ".png", signature: (buffer) => buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  "image/webp": { extension: ".webp", signature: (buffer) => buffer.subarray(0, 4).toString() === "RIFF" && buffer.subarray(8, 12).toString() === "WEBP" },
};

// Converts upload-size and multipart errors into consistent API responses.
function handleDocumentUpload(req, res, next) {
  documentUpload.single("file")(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
        message:
          error.code === "LIMIT_FILE_SIZE"
            ? "The uploaded file must be 10 MB or smaller"
            : "Unable to process the uploaded file",
      });
    }
    return next(error);
  });
}

// Parses the first worksheet into objects and rejects workbooks missing required column names.
async function readExcelRows(buffer, requiredHeaders = []) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const headers = sheet
    .getRow(1)
    .values.slice(1)
    .map((header) => String(header || "").trim());
  const missingHeaders = requiredHeaders.filter(
    (header) => !headers.includes(header),
  );
  if (missingHeaders.length) {
    const error = new Error(
      `Missing required columns: ${missingHeaders.join(", ")}`,
    );
    error.code = "MISSING_REQUIRED_HEADERS";
    throw error;
  }

  return Array.from({ length: Math.max(sheet.rowCount - 1, 0) }, (_, index) => {
    const row = sheet.getRow(index + 2);
    return Object.fromEntries(
      headers.map((header, column) => [
        header,
        row.getCell(column + 1).text.trim(),
      ]),
    );
  }).filter((row) => Object.values(row).some(Boolean));
}

// Records skipped import rows and retains a bounded sample for the API response.
function recordImportSkip(tracker, rowNumber, reason) {
  tracker.skipped++;
  tracker.skipReasons[reason] = (tracker.skipReasons[reason] || 0) + 1;
  if (tracker.skippedRows.length < 20)
    tracker.skippedRows.push({ row: rowNumber, reason });
}

// Returns account and record totals used by the admin dashboard.
router.get("/stats", auth, allow("ADMIN"), async (req, res) => {
  const [students, faculty, attendance, marks] = await Promise.all([
    User.countDocuments({ role: "STUDENT", active: true }),
    User.countDocuments({ role: "FACULTY", active: true }),
    Attendance.countDocuments(),
    Mark.countDocuments(),
  ]);
  res.json({
    students,
    faculty,
    attendanceRecords: attendance,
    markRecords: marks,
  });
});

// Creates per-student notifications for all active students or one selected section.
router.post(
  "/notifications",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    const body =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? req.body
        : {};
    const { title, message, audience } = body;
    if (
      typeof title !== "string" ||
      title.trim().length < 2 ||
      title.trim().length > 120 ||
      typeof message !== "string" ||
      message.trim().length < 2 ||
      message.trim().length > 2000 ||
      !["ALL", ...sections].includes(audience)
    )
      return res.status(400).json({
        message: "Enter a title, message and valid audience",
      });

    const studentFilter = {
      role: "STUDENT",
      active: true,
      ...(audience === "ALL" ? {} : { section: audience }),
    };
    const students = await User.find(studentFilter).select("_id");
    if (!students.length)
      return res.status(404).json({
        message: "There are no active students in the selected audience",
      });

    const notifications = await Notification.insertMany(
      students.map((student) => ({
        studentId: student._id,
        type: "NOTICE",
        title: title.trim(),
        message: message.trim(),
      })),
    );
    res.status(201).json({
      message: "Notification sent",
      audience,
      recipientCount: notifications.length,
    });
  }),
);

// Lists campus accounts without exposing stored password hashes.
router.get("/users", auth, allow("ADMIN"), async (req, res) => {
  const users = await User.find({})
    .select("-passwordHash")
    .sort({ role: 1, name: 1 });
  res.json(users);
});

// Creates a student account after validating credentials and academic placement.
router.post("/students", auth, allow("ADMIN"), async (req, res) => {
  const {
    name,
    email,
    password,
    enrollmentNo,
    section,
    stream,
    year,
    semester,
    division,
    mobile,
  } = req.body;
  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    !password ||
    typeof enrollmentNo !== "string" ||
    !enrollmentNo.trim() ||
    !sections.includes(section) ||
    (stream != null && typeof stream !== "string") ||
    (division != null && typeof division !== "string") ||
    (mobile != null && typeof mobile !== "string") ||
    (year != null &&
      year !== "" &&
      (!Number.isInteger(Number(year)) || Number(year) < 1)) ||
    (semester != null &&
      semester !== "" &&
      (!Number.isInteger(Number(semester)) || Number(semester) < 1))
  )
    return res.status(400).json({ message: "Complete all required student fields" });
  if (!isValidEmail(email.trim()))
    return res.status(400).json({ message: "Enter a valid email address" });
  if (password.length < 8)
    return res.status(400).json({ message: "Password must be at least 8 characters" });

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedEnrollment = enrollmentNo.trim();
    const existing = await User.findOne({
      $or: [{ email: normalizedEmail }, { enrollmentNo: normalizedEnrollment }],
    });
    if (existing)
      return res
        .status(409)
        .json({ message: "That email or enrollment number is already in use" });

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: "STUDENT",
      enrollmentNo: normalizedEnrollment,
      section,
      stream: stream?.trim() || section,
      year: year ? Number(year) : undefined,
      semester: semester ? Number(semester) : undefined,
      division: division?.trim(),
      mobile: mobile?.trim(),
    });
    res.status(201).json({ id: user._id, message: "Student account created" });
  } catch (error) {
    if (isDuplicateKeyError(error))
      return res
        .status(409)
        .json({ message: "That email or enrollment number is already in use" });
    console.error("Student account creation failed:", error);
    return res.status(500).json({ message: "Unable to create student account" });
  }
});

// Updates a student's account and academic fields after enforcing uniqueness and valid values.
router.patch(
  "/students/:id",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid student account" });

    const {
      name,
      email,
      password,
      enrollmentNo,
      section,
      stream,
      year,
      semester,
      division,
      mobile,
    } = req.body;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof enrollmentNo !== "string" ||
      !enrollmentNo.trim() ||
      !sections.includes(section) ||
      (password != null && typeof password !== "string") ||
      (stream != null && typeof stream !== "string") ||
      (division != null && typeof division !== "string") ||
      (mobile != null && typeof mobile !== "string") ||
      (year != null &&
        year !== "" &&
        (!Number.isInteger(Number(year)) || Number(year) < 1)) ||
      (semester != null &&
        semester !== "" &&
        (!Number.isInteger(Number(semester)) || Number(semester) < 1))
    )
      return res.status(400).json({ message: "Complete all required student fields" });
    if (!isValidEmail(email.trim()))
      return res.status(400).json({ message: "Enter a valid email address" });
    if (password && password.length < 8)
      return res.status(400).json({ message: "New password must be at least 8 characters" });

    const student = await User.findOne({
      _id: req.params.id,
      role: "STUDENT",
    });
    if (!student)
      return res.status(404).json({ message: "Student account not found" });

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedEnrollment = enrollmentNo.trim();
    const duplicate = await User.findOne({
      _id: { $ne: student._id },
      $or: [{ email: normalizedEmail }, { enrollmentNo: normalizedEnrollment }],
    }).select("_id");
    if (duplicate)
      return res
        .status(409)
        .json({ message: "That email or enrollment number is already in use" });

    const emailChanged = normalizedEmail !== student.email;
    student.name = name.trim();
    student.email = normalizedEmail;
    student.enrollmentNo = normalizedEnrollment;
    student.section = section;
    student.stream = stream?.trim() || section;
    student.year = year ? Number(year) : undefined;
    student.semester = semester ? Number(semester) : undefined;
    student.division = division?.trim();
    student.mobile = mobile?.trim();
    if (password) {
      student.passwordHash = await bcrypt.hash(password, 12);
      student.studentOtpHash = undefined;
      student.studentOtpExpiresAt = undefined;
      student.studentOtpAttempts = undefined;
      student.passwordResetOtpHash = undefined;
      student.passwordResetOtpExpiresAt = undefined;
      student.passwordResetOtpAttempts = undefined;
      student.failedLoginAttempts = 0;
      student.loginBlockedUntil = undefined;
    }
    if (emailChanged) {
      student.studentOtpHash = undefined;
      student.studentOtpExpiresAt = undefined;
      student.studentOtpAttempts = undefined;
      student.passwordResetOtpHash = undefined;
      student.passwordResetOtpExpiresAt = undefined;
      student.passwordResetOtpAttempts = undefined;
    }

    try {
      await student.save();
    } catch (error) {
      if (isDuplicateKeyError(error))
        return res
          .status(409)
          .json({ message: "That email or enrollment number is already in use" });
      throw error;
    }

    res.json({
      message: "Student account updated",
      user: {
        _id: student._id,
        name: student.name,
        email: student.email,
        enrollmentNo: student.enrollmentNo,
        section: student.section,
        stream: student.stream,
        year: student.year,
        semester: student.semester,
        division: student.division,
        mobile: student.mobile,
        role: student.role,
        active: student.active,
      },
    });
  }),
);

// Removes a student account together with attendance, marks, and notifications tied to it.
router.delete(
  "/students/:id",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid student account" });

    const student = await User.findOne({
      _id: req.params.id,
      role: "STUDENT",
    }).select("_id name");
    if (!student)
      return res.status(404).json({ message: "Student account not found" });

    await Promise.all([
      Attendance.deleteMany({ studentId: student._id }),
      Mark.deleteMany({ studentId: student._id }),
      Notification.deleteMany({ studentId: student._id }),
    ]);
    await User.deleteOne({ _id: student._id, role: "STUDENT" });

    res.json({
      message: `${student.name}'s account was deleted along with their attendance, marks, and notifications.`,
    });
  }),
);


router.post("/faculty", auth, allow("ADMIN"), async (req, res) => {
  const { name, email, password, employeeId, section } = req.body;
  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    !password ||
    typeof employeeId !== "string" ||
    !employeeId.trim() ||
    !sections.includes(section)
  )
    return res.status(400).json({ message: "Complete all required faculty fields" });
  if (!isValidEmail(email.trim()))
    return res.status(400).json({ message: "Enter a valid email address" });
  if (password.length < 8)
    return res.status(400).json({ message: "Password must be at least 8 characters" });

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedEmployeeId = employeeId.trim();
    const existing = await User.findOne({
      $or: [{ email: normalizedEmail }, { employeeId: normalizedEmployeeId }],
    });
    if (existing)
      return res
        .status(409)
        .json({ message: "That email or employee ID is already in use" });

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: "FACULTY",
      employeeId: normalizedEmployeeId,
      section,
    });
    res.status(201).json({ id: user._id, message: "Faculty account created" });
  } catch (error) {
    if (isDuplicateKeyError(error))
      return res
        .status(409)
        .json({ message: "That email or employee ID is already in use" });
    console.error("Faculty account creation failed:", error);
    return res.status(500).json({ message: "Unable to create faculty account" });
  }
});

// Updates a faculty account while protecting assigned timetable and subject relationships.
router.patch(
  "/faculty/:id",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid faculty account" });

    const { name, email, employeeId, section, password } = req.body;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof employeeId !== "string" ||
      !employeeId.trim() ||
      !sections.includes(section) ||
      (password != null && typeof password !== "string")
    )
      return res.status(400).json({ message: "Complete all required faculty fields" });
    if (!isValidEmail(email.trim()))
      return res.status(400).json({ message: "Enter a valid email address" });
    if (password && password.length < 8)
      return res.status(400).json({ message: "New password must be at least 8 characters" });

    const faculty = await User.findOne({
      _id: req.params.id,
      role: "FACULTY",
    });
    if (!faculty)
      return res.status(404).json({ message: "Faculty account not found" });

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedEmployeeId = employeeId.trim();
    const duplicate = await User.findOne({
      _id: { $ne: faculty._id },
      $or: [{ email: normalizedEmail }, { employeeId: normalizedEmployeeId }],
    }).select("_id");
    if (duplicate)
      return res
        .status(409)
        .json({ message: "That email or employee ID is already in use" });

    if (section !== faculty.section) {
      const [assignedSubjects, scheduledClasses] = await Promise.all([
        Subject.exists({ facultyId: faculty._id }),
        Timetable.exists({ facultyId: faculty._id }),
      ]);
      if (assignedSubjects || scheduledClasses)
        return res.status(409).json({
          message:
            "Remove or reassign this faculty member's subjects and timetable classes before changing their section",
        });
    }

    faculty.name = name.trim();
    faculty.email = normalizedEmail;
    faculty.employeeId = normalizedEmployeeId;
    faculty.section = section;
    if (password) faculty.passwordHash = await bcrypt.hash(password, 12);

    try {
      await faculty.save();
    } catch (error) {
      if (isDuplicateKeyError(error))
        return res
          .status(409)
          .json({ message: "That email or employee ID is already in use" });
      throw error;
    }

    res.json({
      message: "Faculty account updated",
      user: {
        _id: faculty._id,
        name: faculty.name,
        email: faculty.email,
        employeeId: faculty.employeeId,
        section: faculty.section,
        role: faculty.role,
        active: faculty.active,
      },
    });
  }),
);

// Removes faculty schedule links and unassigns subjects before deleting the account.
router.delete(
  "/faculty/:id",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid faculty account" });

    const faculty = await User.findOne({
      _id: req.params.id,
      role: "FACULTY",
    }).select("_id name");
    if (!faculty)
      return res.status(404).json({ message: "Faculty account not found" });

    await Promise.all([
      Timetable.deleteMany({ facultyId: faculty._id }),
      Subject.updateMany(
        { facultyId: faculty._id },
        { $unset: { facultyId: 1 } },
      ),
    ]);
    await User.deleteOne({ _id: faculty._id, role: "FACULTY" });

    res.json({
      message: `${faculty.name}'s account was deleted. Attendance history was preserved; their timetable classes were removed.`,
    });
  }),
);

// Imports student rows from an Excel workbook and reports created, updated, and skipped rows.
router.post(
  "/students/import",
  auth,
  allow("ADMIN"),
  upload.single("file"),
  asyncRoute(async (req, res) => {
    if (!req.file)
      return res.status(400).json({ message: "Excel .xlsx file required" });
    if (!/\.xlsx$/i.test(req.file.originalname))
      return res.status(400).json({ message: "Only .xlsx files are supported" });
    let rows;
    try {
      rows = await readExcelRows(req.file.buffer, [
        "enrollmentNo",
        "name",
        "email",
        "section",
      ]);
    } catch (error) {
      if (error.code === "MISSING_REQUIRED_HEADERS")
        return res.status(400).json({ message: error.message });
      return res.status(400).json({ message: "The uploaded .xlsx file is invalid" });
    }
    let created = 0,
      updated = 0;
    const tracker = { skipped: 0, skipReasons: {}, skippedRows: [] };
    const updateExisting = req.body.updateExisting === "true";

    for (const [index, row] of rows.entries()) {
      try {
        const enrollmentNo = String(row.enrollmentNo || "").trim();
        const email = String(row.email || "").trim().toLowerCase();
        const name = String(row.name || "").trim();
        const section = String(row.section || "").trim();
        const missingValues = [
          ["enrollmentNo", enrollmentNo],
          ["name", name],
          ["email", email],
          ["section", section],
        ]
          .filter(([, value]) => !value)
          .map(([field]) => field);

        let reason;
        if (missingValues.length) {
          reason = `Missing required value(s): ${missingValues.join(", ")}`;
        } else if (!isValidEmail(email)) {
          reason = "Invalid email address";
        } else if (!sections.includes(section)) {
          reason = `Invalid section "${section}" (use ${sections.join(", ")})`;
        } else if (
          (row.year &&
            (!Number.isInteger(Number(row.year)) || Number(row.year) < 1)) ||
          (row.semester &&
            (!Number.isInteger(Number(row.semester)) ||
              Number(row.semester) < 1))
        ) {
          reason = "Year and semester must be positive whole numbers";
        }

        if (reason) {
          recordImportSkip(tracker, index + 2, reason);
          continue;
        }

        const existingStudent = await User.findOne({
          enrollmentNo,
          role: "STUDENT",
        });
        if (existingStudent && !updateExisting) {
          recordImportSkip(
            tracker,
            index + 2,
            "Enrollment number already exists (enable update existing to update it)",
          );
          continue;
        }

        const duplicateEmail = await User.findOne({
          email,
          ...(existingStudent ? { _id: { $ne: existingStudent._id } } : {}),
        }).select("_id");
        if (duplicateEmail) {
          recordImportSkip(
            tracker,
            index + 2,
            "Email address is already used by another account",
          );
          continue;
        }

        if (existingStudent) {
          existingStudent.name = name;
          existingStudent.email = email;
          existingStudent.section = section;
          if (row.stream) existingStudent.stream = String(row.stream).trim();
          if (row.year) existingStudent.year = Number(row.year);
          if (row.semester) existingStudent.semester = Number(row.semester);
          if (row.division) existingStudent.division = String(row.division).trim();
          if (row.mobile) existingStudent.mobile = String(row.mobile).trim();
          await existingStudent.save();
          updated++;
        } else {
          const defaultPassword = enrollmentNo + "@Acadexa";
          const passwordHash = await bcrypt.hash(defaultPassword, 12);
          await User.create({
            name,
            email,
            passwordHash,
            role: "STUDENT",
            enrollmentNo,
            section,
            stream: String(row.stream || section).trim(),
            year: Number(row.year || 1),
            semester: Number(row.semester || 1),
            division: String(row.division || "A").trim(),
            mobile: String(row.mobile || "").trim(),
          });
          created++;
        }
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          recordImportSkip(
            tracker,
            index + 2,
            "Email or enrollment number already exists",
          );
          continue;
        }
        if (error.name === "ValidationError") {
          const reason = `Invalid student data: ${Object.values(error.errors)
            .map((validationError) => validationError.message)
            .join(", ")}`;
          recordImportSkip(tracker, index + 2, reason);
          continue;
        }
        console.error(`Student import failed on Excel row ${index + 2}:`, error);
        throw error;
      }
    }
    res.json({
      message: "Import completed",
      created,
      updated,
      skipped: tracker.skipped,
      skipReasons: tracker.skipReasons,
      skippedRows: tracker.skippedRows,
      skippedRowsTruncated:
        tracker.skipped > tracker.skippedRows.length,
    });
  }),
);

// Imports or updates faculty accounts from a validated Excel workbook.
router.post(
  "/faculty/import",
  auth,
  allow("ADMIN"),
  upload.single("file"),
  asyncRoute(async (req, res) => {
    if (!req.file)
      return res.status(400).json({ message: "Excel .xlsx file required" });
    if (!/\.xlsx$/i.test(req.file.originalname))
      return res.status(400).json({ message: "Only .xlsx files are supported" });

    let rows;
    try {
      rows = await readExcelRows(req.file.buffer, [
        "employeeId",
        "name",
        "email",
        "section",
      ]);
    } catch (error) {
      if (error.code === "MISSING_REQUIRED_HEADERS")
        return res.status(400).json({ message: error.message });
      return res.status(400).json({ message: "The uploaded .xlsx file is invalid" });
    }

    let created = 0;
    let updated = 0;
    const tracker = { skipped: 0, skipReasons: {}, skippedRows: [] };
    const updateExisting = req.body.updateExisting === "true";

    for (const [index, row] of rows.entries()) {
      const rowNumber = index + 2;
      const employeeId = String(row.employeeId || "").trim();
      const name = String(row.name || "").trim();
      const email = String(row.email || "").trim().toLowerCase();
      const section = String(row.section || "").trim().toUpperCase();
      const password = String(row.password || "");

      let reason;
      if (!employeeId || !name || !email || !section) {
        reason = "Employee ID, name, email, and section are required";
      } else if (!isValidEmail(email)) {
        reason = "Invalid email address";
      } else if (!sections.includes(section)) {
        reason = `Invalid section "${section}" (use ${sections.join(", ")})`;
      } else if (password && password.length < 8) {
        reason = "Password must be at least 8 characters";
      }
      if (reason) {
        recordImportSkip(tracker, rowNumber, reason);
        continue;
      }

      try {
        const existingFaculty = await User.findOne({
          employeeId,
          role: "FACULTY",
        });
        if (existingFaculty && !updateExisting) {
          recordImportSkip(
            tracker,
            rowNumber,
            "Employee ID already exists (enable update existing to update it)",
          );
          continue;
        }
        if (!existingFaculty && password.length < 8) {
          recordImportSkip(
            tracker,
            rowNumber,
            "A password of at least 8 characters is required for a new faculty account",
          );
          continue;
        }

        const duplicateEmail = await User.findOne({
          email,
          ...(existingFaculty ? { _id: { $ne: existingFaculty._id } } : {}),
        }).select("_id");
        if (duplicateEmail) {
          recordImportSkip(
            tracker,
            rowNumber,
            "Email address is already used by another account",
          );
          continue;
        }

        if (existingFaculty) {
          if (section !== existingFaculty.section) {
            const [assignedSubjects, scheduledClasses] = await Promise.all([
              Subject.exists({ facultyId: existingFaculty._id }),
              Timetable.exists({ facultyId: existingFaculty._id }),
            ]);
            if (assignedSubjects || scheduledClasses) {
              recordImportSkip(
                tracker,
                rowNumber,
                "Reassign this faculty member's subjects and timetable classes before changing section",
              );
              continue;
            }
          }
          existingFaculty.name = name;
          existingFaculty.email = email;
          existingFaculty.section = section;
          if (password)
            existingFaculty.passwordHash = await bcrypt.hash(password, 12);
          await existingFaculty.save();
          updated++;
        } else {
          await User.create({
            name,
            email,
            passwordHash: await bcrypt.hash(password, 12),
            role: "FACULTY",
            employeeId,
            section,
          });
          created++;
        }
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          recordImportSkip(
            tracker,
            rowNumber,
            "Email or employee ID already exists",
          );
          continue;
        }
        if (error.name === "ValidationError") {
          const validationReason = `Invalid faculty data: ${Object.values(
            error.errors,
          )
            .map((validationError) => validationError.message)
            .join(", ")}`;
          recordImportSkip(tracker, rowNumber, validationReason);
          continue;
        }
        console.error(`Faculty import failed on Excel row ${rowNumber}:`, error);
        throw error;
      }
    }

    res.json({
      message: "Faculty import completed",
      created,
      updated,
      skipped: tracker.skipped,
      skipReasons: tracker.skipReasons,
      skippedRows: tracker.skippedRows,
      skippedRowsTruncated: tracker.skipped > tracker.skippedRows.length,
    });
  }),
);

// Imports timetable slots and validates referenced subjects, faculty, days, and times.
router.post(
  "/timetable/import",
  auth,
  allow("ADMIN"),
  upload.single("file"),
  asyncRoute(async (req, res) => {
    if (!req.file)
      return res.status(400).json({ message: "Excel .xlsx file required" });
    if (!/\.xlsx$/i.test(req.file.originalname))
      return res.status(400).json({ message: "Only .xlsx files are supported" });

    let rows;
    try {
      rows = await readExcelRows(req.file.buffer, [
        "section",
        "semester",
        "day",
        "subjectCode",
        "facultyEmployeeId",
        "startTime",
        "endTime",
      ]);
    } catch (error) {
      if (error.code === "MISSING_REQUIRED_HEADERS")
        return res.status(400).json({ message: error.message });
      return res.status(400).json({ message: "The uploaded .xlsx file is invalid" });
    }

    let created = 0;
    let updated = 0;
    const tracker = { skipped: 0, skipReasons: {}, skippedRows: [] };
    const updateExisting = req.body.updateExisting === "true";

    for (const [index, row] of rows.entries()) {
      const rowNumber = index + 2;
      try {
        const section = String(row.section || row.sectionName || "").trim().toUpperCase();
        const semester = Number(row.semester || 1);
        const day = String(row.day || "").trim();
        const subjectCode = String(row.subjectCode || row.code || "").trim().toUpperCase();
        const subjectName = String(row.subjectName || "").trim();
        const rawFacultyId = String(
          row.facultyId || row.facultyEmployeeId || row.employeeId || row.faculty || "",
        ).trim();
        const startTime = String(row.startTime || "").trim();
        const endTime = String(row.endTime || "").trim();
        const room = String(row.room || "").trim();

        if (
          !sections.includes(section) ||
          !Number.isInteger(semester) ||
          semester < 1 ||
          semester > 8 ||
          !weekdays.includes(day) ||
          !subjectCode ||
          !startTime ||
          !endTime ||
          !isValidTime(startTime) ||
          !isValidTime(endTime) ||
          startTime >= endTime
        ) {
          recordImportSkip(tracker, rowNumber, "Invalid section, semester, day, subject, or time");
          continue;
        }

        const subject = await Subject.findOne({
          code: subjectCode,
          section,
          $or: [
            { semester },
            ...(semester === 1 ? [{ semester: { $exists: false } }] : []),
          ],
        }).select("_id name section semester facultyId");

        if (!subject) {
          recordImportSkip(tracker, rowNumber, `Subject ${subjectCode} was not found in ${section}, semester ${semester}`);
          continue;
        }

        const facultyQuery = {
          role: "FACULTY",
          section,
          active: true,
        };
        const facultyValue = rawFacultyId;
        if (facultyValue) {
          facultyQuery.$or = [
            { employeeId: facultyValue },
            { name: new RegExp(`^${facultyValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
          ];
        }

        const faculty = await User.findOne(facultyQuery).select("_id name employeeId section");
        if (!faculty) {
          recordImportSkip(tracker, rowNumber, `Faculty "${facultyValue}" was not found in ${section}`);
          continue;
        }

        if (subject.facultyId && subject.facultyId.toString() !== faculty._id.toString()) {
          const assignedFaculty = await User.findOne({
            _id: subject.facultyId,
            role: "FACULTY",
            section,
            active: true,
          }).select("_id");
          if (!assignedFaculty) {
            recordImportSkip(tracker, rowNumber, "The subject's currently assigned faculty is no longer active or in this section");
            continue;
          }
        }

        const existingClass = await Timetable.findOne({
          section,
          day,
          subjectId: subject._id,
          $or: [
            { semester },
            ...(semester === 1 ? [{ semester: { $exists: false } }] : []),
          ],
        });
        if (existingClass && !updateExisting) {
          recordImportSkip(
            tracker,
            rowNumber,
            "This subject already has a timetable entry for that day (enable update existing to update it)",
          );
          continue;
        }

        const overlap = {
          day,
          startTime: { $lt: endTime },
          endTime: { $gt: startTime },
          ...(existingClass ? { _id: { $ne: existingClass._id } } : {}),
        };

        const existingSectionSlot = await Timetable.findOne({
          ...overlap,
          section,
          $or: [
            { semester },
            ...(semester === 1 ? [{ semester: { $exists: false } }] : []),
          ],
        });
        if (existingSectionSlot) {
          recordImportSkip(tracker, rowNumber, "This time overlaps another class in the section");
          continue;
        }

        const existingFacultySlot = await Timetable.findOne({
          ...overlap,
          facultyId: faculty._id,
        });
        if (existingFacultySlot) {
          recordImportSkip(tracker, rowNumber, "This time overlaps another class for the faculty member");
          continue;
        }

        if (
          subject.facultyId?.toString() !== faculty._id.toString() ||
          (subjectName && subject.name !== subjectName)
        ) {
          subject.facultyId = faculty._id;
          if (subjectName) subject.name = subjectName.trim();
          await subject.save();
        }

        if (existingClass) {
          existingClass.facultyId = faculty._id;
          existingClass.startTime = startTime;
          existingClass.endTime = endTime;
          if (room) existingClass.room = room;
          await existingClass.save();
          updated++;
        } else {
          await Timetable.create({
            section,
            semester,
            day,
            subjectId: subject._id,
            facultyId: faculty._id,
            startTime,
            endTime,
            room,
          });
          created++;
        }
      } catch (error) {
        if (isDuplicateKeyError(error) || error.name === "ValidationError") {
          recordImportSkip(tracker, rowNumber, "Timetable row conflicts with existing data or is invalid");
          continue;
        }
        console.error(`Timetable import failed on Excel row ${rowNumber}:`, error);
        throw error;
      }
    }

    res.json({
      message: "Timetable import completed",
      created,
      updated,
      skipped: tracker.skipped,
      skipReasons: tracker.skipReasons,
      skippedRows: tracker.skippedRows,
      skippedRowsTruncated: tracker.skipped > tracker.skippedRows.length,
    });
  }),
);

// Imports exam marks while resolving students/subjects and tracking invalid workbook rows.
router.post(
  "/marks/import",
  auth,
  allow("ADMIN"),
  upload.single("file"),
  asyncRoute(async (req, res) => {
    if (!req.file)
      return res.status(400).json({ message: "Excel .xlsx file required" });
    if (!/\.xlsx$/i.test(req.file.originalname))
      return res.status(400).json({ message: "Only .xlsx files are supported" });
    let rows;
    try {
      rows = await readExcelRows(req.file.buffer, [
        "enrollmentNo",
        "examName",
        "subjectCode",
        "marks",
      ]);
    } catch (error) {
      if (error.code === "MISSING_REQUIRED_HEADERS")
        return res.status(400).json({ message: error.message });
      return res.status(400).json({ message: "The uploaded .xlsx file is invalid" });
    }
    let created = 0;
    let updated = 0;
    const tracker = { skipped: 0, skipReasons: {}, skippedRows: [] };
    const updateExisting = req.body.updateExisting !== "false";

    for (const [index, row] of rows.entries()) {
      const rowNumber = index + 2;
      try {
        const enrollmentNo = String(row.enrollmentNo || "").trim();
        const examName = String(row.examName || "").trim();
        const subjectCode = String(row.subjectCode || "").trim().toUpperCase();
        const rawMarks = String(row.marks || "").trim();
        const rawMaxMarks = String(row.maxMarks || "").trim();
        const marks = rawMarks ? Number(rawMarks) : Number.NaN;
        const maxMarks = rawMaxMarks ? Number(rawMaxMarks) : null;
        const [student, subject] = await Promise.all([
          User.findOne({ enrollmentNo, role: "STUDENT" }),
          Subject.findOne({ code: subjectCode }),
        ]);
        if (
          !student ||
          !subject ||
          !examName ||
          !Number.isFinite(marks) ||
          (maxMarks != null && !Number.isFinite(maxMarks))
        ) {
          recordImportSkip(
            tracker,
            rowNumber,
            !student
              ? `Student with enrollment number "${enrollmentNo}" was not found`
              : !subject
                ? `Subject "${subjectCode}" was not found`
                : "Exam name, marks, or maximum marks are invalid",
          );
          continue;
        }

        const markKey = {
          examName,
          studentId: student._id,
          subjectCode: subject.code,
        };
        const existingMark = await Mark.findOne(markKey).select("_id maxMarks");
        if (existingMark && !updateExisting) {
          recordImportSkip(
            tracker,
            rowNumber,
            "Marks record already exists (enable update existing to update it)",
          );
          continue;
        }

        await Mark.findOneAndUpdate(
          markKey,
          {
            ...markKey,
            enrollmentNo: student.enrollmentNo,
            subjectId: subject._id,
            marks,
            maxMarks: maxMarks ?? existingMark?.maxMarks ?? 100,
          },
          { upsert: true, new: true, runValidators: true },
        );
        if (existingMark) updated++;
        else created++;
      } catch (error) {
        if (isDuplicateKeyError(error) || error.name === "ValidationError") {
          recordImportSkip(tracker, rowNumber, "Marks row conflicts with existing data or is invalid");
          continue;
        }
        console.error(`Marks import failed on Excel row ${rowNumber}:`, error);
        throw error;
      }
    }
    res.json({
      message: "Marks import completed",
      created,
      updated,
      skipped: tracker.skipped,
      skipReasons: tracker.skipReasons,
      skippedRows: tracker.skippedRows,
      skippedRowsTruncated: tracker.skipped > tracker.skippedRows.length,
    });
  }),
);

// Aggregates attendance by admin-selected section, year, semester, and subject filters.
router.get("/attendance/summary", auth, allow("ADMIN"), async (req, res) => {
  const requestedSection = String(req.query.section || "ALL");
  const requestedYear = req.query.year;
  const requestedSemester = req.query.semester;
  const requestedSubject = String(req.query.subject || "ALL");

  if (requestedSection !== "ALL" && !sections.includes(requestedSection)) {
    return res.status(400).json({ message: "Choose a valid section" });
  }

  const yearFilter =
    requestedYear === undefined || requestedYear === "" || requestedYear === "ALL"
      ? null
      : Number(requestedYear);
  if (yearFilter !== null && (!Number.isInteger(yearFilter) || yearFilter < 1)) {
    return res.status(400).json({ message: "Enter a valid year" });
  }

  const semesterFilter =
    requestedSemester === undefined ||
    requestedSemester === "" ||
    requestedSemester === "ALL"
      ? null
      : Number(requestedSemester);
  if (
    semesterFilter !== null &&
    (!Number.isInteger(semesterFilter) || semesterFilter < 1 || semesterFilter > 8)
  ) {
    return res.status(400).json({ message: "Enter a valid semester" });
  }

  let subject = null;
  if (requestedSubject !== "ALL") {
    if (!mongoose.isValidObjectId(requestedSubject))
      return res.status(400).json({ message: "Choose a valid subject" });
    subject = await Subject.findById(requestedSubject).select("section semester");
    if (!subject)
      return res.status(404).json({ message: "Subject not found" });
    if (
      (requestedSection !== "ALL" && requestedSection !== subject.section) ||
      (semesterFilter !== null &&
        semesterFilter !== (subject.semester || 1))
    )
      return res.status(400).json({
        message: "The selected subject does not match the section or semester",
      });
  }

  const sectionFilter = subject?.section || requestedSection;
  const effectiveSemesterFilter =
    subject ? subject.semester || 1 : semesterFilter;
  const studentQuery = {
    role: "STUDENT",
    active: true,
    ...(sectionFilter === "ALL" ? {} : { section: sectionFilter }),
    ...(yearFilter === null ? {} : { year: yearFilter }),
    ...(effectiveSemesterFilter === null
      ? {}
      : effectiveSemesterFilter === 1
        ? { $or: [{ semester: 1 }, { semester: { $exists: false } }] }
        : { semester: effectiveSemesterFilter }),
  };

  const students = await User.find(studentQuery)
    .select("_id section year semester")
    .lean();

  if (!students.length) {
    return res.json([]);
  }

  const groupedStudents = new Map();
  for (const student of students) {
    const section = student.section || "Unknown";
    const year = Number.isInteger(student.year) ? student.year : "All";
    const semester = Number.isInteger(student.semester) ? student.semester : 1;
    const key = `${section}|${year}|${semester}`;
    if (!groupedStudents.has(key)) {
      groupedStudents.set(key, { section, year, semester, studentIds: [] });
    }
    groupedStudents.get(key).studentIds.push(student._id.toString());
  }

  const studentIds = students.map((student) => student._id);
  const attendanceRows = await Attendance.find({
    studentId: { $in: studentIds },
    ...(sectionFilter === "ALL" ? {} : { section: sectionFilter }),
    ...(subject ? { subjectId: subject._id } : {}),
  }).lean();
  const studentGroups = new Map();
  for (const group of groupedStudents.values()) {
    for (const studentId of group.studentIds) {
      studentGroups.set(studentId, group);
    }
  }
  const attendanceByGroup = new Map();
  for (const row of attendanceRows) {
    const group = studentGroups.get(row.studentId.toString());
    if (!group) continue;
    const key = `${group.section}|${group.year}|${group.semester}`;
    const counts = attendanceByGroup.get(key) || { total: 0, present: 0 };
    counts.total++;
    if (row.status === "PRESENT") counts.present++;
    attendanceByGroup.set(key, counts);
  }

  const output = Array.from(groupedStudents.values()).map((group) => {
    const counts =
      attendanceByGroup.get(
        `${group.section}|${group.year}|${group.semester}`,
      ) || { total: 0, present: 0 };

    return {
      section: group.section,
      year: group.year,
      semester: group.semester,
      students: group.studentIds.length,
      totalRecords: counts.total,
      present: counts.present,
      percentage: counts.total
        ? Math.round((counts.present * 100) / counts.total)
        : 0,
    };
  });

  return res.json(output.sort((a, b) => {
    if (a.section !== b.section) return a.section.localeCompare(b.section);
    if (a.year !== b.year) return Number(a.year === "All" ? 0 : a.year) - Number(b.year === "All" ? 0 : b.year);
    return a.semester - b.semester;
  }));
});

// Permanently deletes attendance matching the administrator's selected cohort filters.
router.delete(
  "/attendance",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    const requestedSection = String(req.body.section || "ALL");
    const requestedYear = req.body.year;
    const requestedSemester = req.body.semester;
    const requestedSubject = String(req.body.subject || "ALL");

    if (requestedSection !== "ALL" && !sections.includes(requestedSection))
      return res.status(400).json({ message: "Choose a valid section" });

    const yearFilter =
      requestedYear === undefined ||
      requestedYear === "" ||
      requestedYear === "ALL"
        ? null
        : Number(requestedYear);
    if (yearFilter !== null && (!Number.isInteger(yearFilter) || yearFilter < 1))
      return res.status(400).json({ message: "Enter a valid year" });

    const semesterFilter =
      requestedSemester === undefined ||
      requestedSemester === "" ||
      requestedSemester === "ALL"
        ? null
        : Number(requestedSemester);
    if (
      semesterFilter !== null &&
      (!Number.isInteger(semesterFilter) ||
        semesterFilter < 1 ||
        semesterFilter > 8)
    )
      return res.status(400).json({ message: "Enter a valid semester" });

    let subject = null;
    if (requestedSubject !== "ALL") {
      if (!mongoose.isValidObjectId(requestedSubject))
        return res.status(400).json({ message: "Choose a valid subject" });
      subject = await Subject.findById(requestedSubject).select("section semester");
      if (!subject)
        return res.status(404).json({ message: "Subject not found" });
      if (
        (requestedSection !== "ALL" && requestedSection !== subject.section) ||
        (semesterFilter !== null &&
          semesterFilter !== (subject.semester || 1))
      )
        return res.status(400).json({
          message: "The selected subject does not match the section or semester",
        });
    }

    const sectionFilter = subject?.section || requestedSection;
    const effectiveSemesterFilter =
      subject ? subject.semester || 1 : semesterFilter;
    const studentQuery = {
      role: "STUDENT",
      ...(sectionFilter === "ALL" ? {} : { section: sectionFilter }),
      ...(yearFilter === null ? {} : { year: yearFilter }),
      ...(effectiveSemesterFilter === null
        ? {}
        : effectiveSemesterFilter === 1
          ? { $or: [{ semester: 1 }, { semester: { $exists: false } }] }
          : { semester: effectiveSemesterFilter }),
    };
    const students = await User.find(studentQuery).select("_id");
    if (!students.length)
      return res.json({
        message: "No matching student attendance was found",
        deletedCount: 0,
      });

    const result = await Attendance.deleteMany({
      studentId: { $in: students.map((student) => student._id) },
      ...(sectionFilter === "ALL" ? {} : { section: sectionFilter }),
      ...(subject ? { subjectId: subject._id } : {}),
    });
    return res.json({
      message: "Attendance cleared",
      deletedCount: result.deletedCount,
    });
  }),
);

// Publishes a notice that student routes return to its selected audience.
router.post("/notices", auth, allow("ADMIN"), async (req, res) => {
  const notice = await Notice.create(req.body);
  res.status(201).json(notice);
});

// Lists document metadata for the administrator's upload-management screen.
router.get(
  "/documents",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    const documents = await AcademicDocument.find()
      .select("-fileName")
      .populate("facultyId", "name employeeId section")
      .sort({ createdAt: -1 });
    res.json(documents);
  }),
);

// Validates and stores an uploaded event/exam document and its student audience metadata.
router.post(
  "/documents",
  auth,
  allow("ADMIN"),
  handleDocumentUpload,
  asyncRoute(async (req, res) => {
    const {
      title,
      description = "",
      category,
      section,
      year,
      semester,
      facultyId,
    } = req.body;
    const normalizedYear = year === "ALL" || year === "" ? null : Number(year);
    const normalizedSemester =
      semester === "ALL" || semester === "" ? null : Number(semester);
    const normalizedFacultyId = facultyId || null;

    if (
      typeof title !== "string" ||
      title.trim().length < 2 ||
      title.trim().length > 120 ||
      typeof description !== "string" ||
      description.trim().length > 500 ||
      !["EVENT", "EXAM_TIMETABLE", "OTHER"].includes(category) ||
      !["ALL", ...sections].includes(section) ||
      (normalizedYear !== null &&
        (!Number.isInteger(normalizedYear) ||
          normalizedYear < 1 ||
          normalizedYear > 4)) ||
      (normalizedSemester !== null &&
        (!Number.isInteger(normalizedSemester) ||
          normalizedSemester < 1 ||
          normalizedSemester > 8)) ||
      (normalizedFacultyId &&
        !mongoose.isValidObjectId(normalizedFacultyId)) ||
      !req.file
    )
      return res.status(400).json({
        message: "Enter a title, category, valid audience and PDF/image file",
      });

    const fileType = Object.prototype.hasOwnProperty.call(
      documentTypes,
      req.file.mimetype,
    )
      ? documentTypes[req.file.mimetype]
      : null;
    if (!fileType || !fileType.signature(req.file.buffer))
      return res.status(400).json({
        message: "Only valid PDF, JPEG, PNG or WebP files can be uploaded",
      });

    if (normalizedFacultyId) {
      const [faculty, assignedSubject] = await Promise.all([
        User.findOne({
          _id: normalizedFacultyId,
          role: "FACULTY",
          active: true,
          ...(section === "ALL" ? {} : { section }),
        }).select("_id"),
        Subject.findOne({
          facultyId: normalizedFacultyId,
          ...(section === "ALL" ? {} : { section }),
          ...(normalizedSemester === null
            ? {}
            : {
                $or: [
                  { semester: normalizedSemester },
                  ...(normalizedSemester === 1
                    ? [{ semester: { $exists: false } }]
                    : []),
                ],
              }),
        }).select("_id"),
      ]);
      if (!faculty || !assignedSubject)
        return res.status(400).json({
          message:
            "Choose an active faculty member assigned to the selected section and semester",
        });
    }

    await fs.promises.mkdir(documentDirectory, { recursive: true });
    const fileName = `${crypto.randomUUID()}${fileType.extension}`;
    const filePath = path.join(documentDirectory, fileName);
    await fs.promises.writeFile(filePath, req.file.buffer, { flag: "wx" });

    try {
      const document = await AcademicDocument.create({
        title: title.trim(),
        description: description.trim(),
        category,
        section,
        year: normalizedYear,
        semester: normalizedSemester,
        facultyId: normalizedFacultyId,
        fileName,
        mimeType: req.file.mimetype,
        originalName: path.basename(req.file.originalname).slice(0, 255),
      });
      return res.status(201).json(document);
    } catch (error) {
      await fs.promises.unlink(filePath).catch((cleanupError) => {
        console.error("Unable to remove an incomplete document upload:", cleanupError);
      });
      throw error;
    }
  }),
);

// Streams a stored document back to an authenticated administrator for preview/download.
router.get(
  "/documents/:id/file",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid document" });
    const document = await AcademicDocument.findById(req.params.id).select(
      "fileName mimeType originalName",
    );
    if (!document)
      return res.status(404).json({ message: "Document not found" });
    res.type(document.mimeType);
    return res.download(
      path.join(documentDirectory, document.fileName),
      document.originalName,
    );
  }),
);

// Deletes a published document and its associated stored upload.
router.delete(
  "/documents/:id",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid document" });
    const document = await AcademicDocument.findById(req.params.id);
    if (!document)
      return res.status(404).json({ message: "Document not found" });
    await fs.promises.unlink(
      path.join(documentDirectory, document.fileName),
    );
    await document.deleteOne();
    res.json({ message: "Document deleted" });
  }),
);

// Lists subject records used by admin management and dashboard filter controls.
router.get(
  "/subjects",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    const subjects = await Subject.find()
      .populate("facultyId", "name employeeId section")
      .sort({ section: 1, semester: 1, code: 1 });
    res.json(
      subjects.map((subject) => ({
        ...subject.toObject(),
        semester: subject.semester || 1,
      })),
    );
  }),
);

// Validates subject fields shared by subject creation and update endpoints.
function validateSubjectInput(body) {
  return (
    typeof body?.code === "string" &&
    /^[A-Za-z0-9_-]{2,20}$/.test(body.code.trim()) &&
    typeof body.name === "string" &&
    body.name.trim().length >= 2 &&
    body.name.trim().length <= 120 &&
    sections.includes(body.section) &&
    Number.isInteger(Number(body.semester)) &&
    Number(body.semester) >= 1 &&
    Number(body.semester) <= 8 &&
    mongoose.isValidObjectId(body.facultyId)
  );
}

// Creates a subject assignment after validating its section, semester, and faculty.
router.post(
  "/subjects",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    if (!validateSubjectInput(req.body))
      return res.status(400).json({
        message: "Enter a valid subject code, name, section, semester and faculty",
      });

    const code = req.body.code.trim().toUpperCase();
    if (await Subject.findOne({ code }).select("_id"))
      return res.status(409).json({ message: "That subject code is already in use" });

    const faculty = await User.findOne({
      _id: req.body.facultyId,
      role: "FACULTY",
      section: req.body.section,
      active: true,
    }).select("_id");
    if (!faculty)
      return res.status(400).json({
        message: "Choose an active faculty member from the selected section",
      });

    try {
      const subject = await Subject.create({
        code,
        name: req.body.name.trim(),
        section: req.body.section,
        semester: Number(req.body.semester),
        facultyId: faculty._id,
      });
      await subject.populate("facultyId", "name employeeId section");
      return res.status(201).json(subject);
    } catch (error) {
      if (isDuplicateKeyError(error))
        return res
          .status(409)
          .json({ message: "That subject code is already in use" });
      throw error;
    }
  }),
);

// Updates a subject assignment while keeping the admin's faculty/section ownership rules.
router.patch(
  "/subjects/:id",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid subject" });
    if (!validateSubjectInput(req.body))
      return res.status(400).json({
        message: "Enter a valid subject code, name, section, semester and faculty",
      });

    const subject = await Subject.findById(req.params.id);
    if (!subject)
      return res.status(404).json({ message: "Subject not found" });

    const code = req.body.code.trim().toUpperCase();
    const duplicate = await Subject.findOne({
      _id: { $ne: subject._id },
      code,
    }).select("_id");
    if (duplicate)
      return res.status(409).json({ message: "That subject code is already in use" });

    const faculty = await User.findOne({
      _id: req.body.facultyId,
      role: "FACULTY",
      section: req.body.section,
      active: true,
    }).select("_id");
    if (!faculty)
      return res.status(400).json({
        message: "Choose an active faculty member from the selected section",
      });

    const nextSemester = Number(req.body.semester);
    const placementChanged =
      subject.section !== req.body.section ||
      (subject.semester || 1) !== nextSemester;
    if (placementChanged) {
      const [timetableEntry, attendanceEntry, markEntry] = await Promise.all([
        Timetable.findOne({ subjectId: subject._id }).select("_id"),
        Attendance.findOne({ subjectId: subject._id }).select("_id"),
        Mark.findOne({
          $or: [{ subjectId: subject._id }, { subjectCode: subject.code }],
        }).select("_id"),
      ]);
      if (timetableEntry || attendanceEntry || markEntry)
        return res.status(409).json({
          message:
            "Section or semester cannot be changed after this subject is used in a timetable, attendance or result record",
        });
    }

    const scheduledEntries = await Timetable.find({
      subjectId: subject._id,
    }).select("_id day startTime endTime");
    const scheduledIds = scheduledEntries.map((entry) => entry._id);
    for (const entry of scheduledEntries) {
      const conflict = await Timetable.findOne({
        _id: { $nin: scheduledIds },
        facultyId: faculty._id,
        day: entry.day,
        startTime: { $lt: entry.endTime },
        endTime: { $gt: entry.startTime },
      }).select("_id");
      if (conflict)
        return res.status(409).json({
          message:
            "The selected faculty member has an overlapping timetable class",
        });
    }

    const previousCode = subject.code;
    subject.code = code;
    subject.name = req.body.name.trim();
    subject.section = req.body.section;
    subject.semester = nextSemester;
    subject.facultyId = faculty._id;
    try {
      await subject.save();
    } catch (error) {
      if (isDuplicateKeyError(error))
        return res
          .status(409)
          .json({ message: "That subject code is already in use" });
      throw error;
    }

    const updates = [];
    if (previousCode !== code)
      updates.push(
        Mark.updateMany(
          {
            $or: [
              { subjectId: subject._id },
              { subjectCode: previousCode },
            ],
          },
          { $set: { subjectCode: code } },
        ),
      );
    if (scheduledIds.length)
      updates.push(
        Timetable.updateMany(
          { _id: { $in: scheduledIds } },
          { $set: { section: subject.section, semester: subject.semester, facultyId: faculty._id } },
        ),
      );
    if (updates.length) await Promise.all(updates);

    await subject.populate("facultyId", "name employeeId section");
    res.json(subject);
  }),
);

// Deletes a subject only when dependent schedule/academic records allow removal.
router.delete(
  "/subjects/:id",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid subject" });
    const subject = await Subject.findById(req.params.id).select("name");
    if (!subject)
      return res.status(404).json({ message: "Subject not found" });

    const [timetableEntry, attendanceEntry, markEntry] = await Promise.all([
      Timetable.findOne({ subjectId: subject._id }).select("_id"),
      Attendance.findOne({ subjectId: subject._id }).select("_id"),
      Mark.findOne({
        $or: [{ subjectId: subject._id }, { subjectCode: subject.code }],
      }).select("_id"),
    ]);
    if (timetableEntry || attendanceEntry || markEntry)
      return res.status(409).json({
        message:
          "This subject has timetable, attendance or result records and cannot be deleted",
      });

    await subject.deleteOne();
    res.json({ message: `${subject.name} was deleted` });
  }),
);

// Aggregates mark percentages into section and semester summaries for the admin dashboard.
router.get("/results/summary", auth, allow("ADMIN"), async (req, res) => {
  const sections = ["BCA", "MBA", "BSC"];
  const out = [];
  for (const section of sections) {
    const students = await User.find({
      role: "STUDENT",
      section,
      active: true,
    });
    const ids = students.map((x) => x._id);
    const marks = await Mark.find({ studentId: { $in: ids } });
    const byStudent = new Map();
    for (const m of marks) {
      const key = m.studentId.toString();
      const x = byStudent.get(key) || { total: 0, max: 0 };
      x.total += Number(m.marks || 0);
      x.max += Number(m.maxMarks || 100);
      byStudent.set(key, x);
    }
    const percentages = [...byStudent.values()]
      .filter((x) => x.max)
      .map((x) => (x.total * 100) / x.max);
    out.push({
      section,
      students: students.length,
      studentsWithResults: percentages.length,
      averagePercentage: percentages.length
        ? Math.round(
            percentages.reduce((a, b) => a + b, 0) / percentages.length,
          )
        : 0,
    });
  }
  res.json(out);
});

// Lists timetable rows with populated subject and faculty details for schedule management.
router.get(
  "/timetable",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    const { section, facultyId } = req.query;
    const semester = req.query.semester == null
      ? null
      : Number(req.query.semester);
    if (section && !sections.includes(section))
      return res.status(400).json({ message: "Select a valid section" });
    if (facultyId && !mongoose.isValidObjectId(facultyId))
      return res.status(400).json({ message: "Select a valid faculty member" });
    if (
      semester != null &&
      (!Number.isInteger(semester) || semester < 1 || semester > 8)
    )
      return res.status(400).json({ message: "Select a valid semester" });

    const filter = {
      ...(section ? { section } : {}),
      ...(facultyId ? { facultyId } : {}),
      ...(semester != null
        ? {
            $or: [
              { semester },
              ...(semester === 1 ? [{ semester: { $exists: false } }] : []),
            ],
          }
        : {}),
    };
    const rows = await Timetable.find(filter)
      .populate("subjectId", "name code semester facultyId")
      .populate("facultyId", "name employeeId")
      .sort({ section: 1, day: 1, startTime: 1 });
    res.json(rows);
  }),
);

// Creates one validated weekly timetable slot and links it to its subject and faculty member.
router.post(
  "/timetable",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    const {
      section,
      semester = 1,
      day,
      subjectId,
      facultyId,
      startTime,
      endTime,
      room,
    } = req.body;
    const classSemester = Number(semester);
    if (
      !sections.includes(section) ||
      !Number.isInteger(classSemester) ||
      classSemester < 1 ||
      classSemester > 8 ||
      !weekdays.includes(day) ||
      !mongoose.isValidObjectId(subjectId) ||
      !mongoose.isValidObjectId(facultyId) ||
      !isValidTime(startTime) ||
      !isValidTime(endTime) ||
      startTime >= endTime ||
      (room != null && typeof room !== "string")
    )
      return res
        .status(400)
        .json({ message: "Enter valid section, day, subject and time" });

    const [subject, faculty] = await Promise.all([
      Subject.findOne({
        _id: subjectId,
        section,
        $or: [
          { semester: classSemester },
          ...(classSemester === 1
            ? [{ semester: { $exists: false } }]
            : []),
        ],
      }),
      User.findOne({
        _id: facultyId,
        role: "FACULTY",
        section,
        active: true,
      }).select("name employeeId"),
    ]);
    if (!subject || !faculty || subject.facultyId?.toString() !== facultyId)
      return res.status(400).json({
        message:
          "Choose the subject's assigned faculty member from the same section",
      });

    const overlap = {
      day,
      startTime: { $lt: endTime },
      endTime: { $gt: startTime },
    };
    const existingSectionSlot = await Timetable.findOne({
      ...overlap,
      section,
      $or: [
        { semester: classSemester },
        ...(classSemester === 1
          ? [{ semester: { $exists: false } }]
          : []),
      ],
    });
    if (existingSectionSlot)
      return res
        .status(409)
        .json({ message: "This section already has a class during that time" });

    const existingFacultySlot = await Timetable.findOne({
      ...overlap,
      facultyId,
    });
    if (existingFacultySlot)
      return res.status(409).json({
        message: "The assigned faculty member already has a class during that time",
      });

    const row = await Timetable.create({
      section,
      semester: classSemester,
      day,
      subjectId: subject._id,
      facultyId,
      startTime,
      endTime,
      room: typeof room === "string" ? room.trim() : "",
    });
    await row.populate([
      { path: "subjectId", select: "name code semester facultyId" },
      { path: "facultyId", select: "name employeeId" },
    ]);
    res.status(201).json(row);
  }),
);

// Updates an existing timetable slot after confirming its referenced academic entities.
router.patch(
  "/timetable/:id",
  auth,
  allow("ADMIN"),
  asyncRoute(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid timetable entry" });

    const { day, subjectId, facultyId, startTime, endTime, room } = req.body;
    if (
      !weekdays.includes(day) ||
      !mongoose.isValidObjectId(subjectId) ||
      !mongoose.isValidObjectId(facultyId) ||
      !isValidTime(startTime) ||
      !isValidTime(endTime) ||
      startTime >= endTime ||
      (room != null && typeof room !== "string")
    )
      return res
        .status(400)
        .json({ message: "Enter valid day, subject and time" });

    const entry = await Timetable.findById(req.params.id);
    if (!entry)
      return res.status(404).json({ message: "Timetable entry not found" });
    const entrySemester = entry.semester || 1;

    const [subject, faculty] = await Promise.all([
      Subject.findOne({
        _id: subjectId,
        section: entry.section,
        $or: [
          { semester: entrySemester },
          ...(entrySemester === 1
            ? [{ semester: { $exists: false } }]
            : []),
        ],
      }),
      User.findOne({
        _id: facultyId,
        role: "FACULTY",
        section: entry.section,
        active: true,
      }).select("name employeeId"),
    ]);
    if (!subject || !faculty || subject.facultyId?.toString() !== facultyId)
      return res.status(400).json({
        message:
          "Choose the subject's assigned faculty member from the same section",
      });

    const overlap = {
      _id: { $ne: entry._id },
      day,
      startTime: { $lt: endTime },
      endTime: { $gt: startTime },
    };
    if (
      await Timetable.findOne({
        ...overlap,
        section: entry.section,
        $or: [
          { semester: entrySemester },
          ...(entrySemester === 1
            ? [{ semester: { $exists: false } }]
            : []),
        ],
      })
    )
      return res
        .status(409)
        .json({ message: "This section already has a class during that time" });

    if (await Timetable.findOne({ ...overlap, facultyId }))
      return res.status(409).json({
        message: "The assigned faculty member already has a class during that time",
      });

    entry.day = day;
    entry.subjectId = subject._id;
    entry.facultyId = facultyId;
    entry.startTime = startTime;
    entry.endTime = endTime;
    entry.room = typeof room === "string" ? room.trim() : "";

    await entry.save();

    await entry.populate([
      { path: "subjectId", select: "name code semester facultyId" },
      { path: "facultyId", select: "name employeeId" },
    ]);
    res.json(entry);
  }),
);

module.exports = router;
