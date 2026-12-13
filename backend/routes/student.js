
const router = require("express").Router();
const fs = require("fs");
const mongoose = require("mongoose");
const path = require("path");
const { auth, allow } = require("../middleware/auth");
const User = require("../models/User");
const Attendance = require("../models/Attendance");
const Subject = require("../models/Subject");
const Mark = require("../models/Mark");
const Notice = require("../models/Notice");
const Notification = require("../models/Notification");
const Timetable = require("../models/Timetable");
const AcademicDocument = require("../models/AcademicDocument");

const documentDirectory = path.join(__dirname, "..", "uploads", "documents");

// Finds documents visible to a student based on section, year, semester, and assigned faculty.
async function documentsForStudent(student, includeFile = false) {
  const semester = student.semester || 1;
  const assignedFacultyIds = await Subject.distinct("facultyId", {
    section: student.section,
    $or: [
      { semester },
      ...(semester === 1 ? [{ semester: { $exists: false } }] : []),
    ],
  });
  const query = AcademicDocument.find({
    $and: [
      { $or: [{ section: "ALL" }, { section: student.section }] },
      { $or: [{ year: null }, { year: student.year || null }] },
      { $or: [{ semester: null }, { semester }] },
      {
        $or: [
          { facultyId: null },
          { facultyId: { $in: assignedFacultyIds.filter(Boolean) } },
        ],
      },
    ],
  }).sort({ createdAt: -1 });
  if (!includeFile) query.select("-fileName");
  return query;
}

// Resolves a valid document ID only from the current student's visible document set.
async function findStudentDocument(student, documentId) {
  if (!mongoose.isValidObjectId(documentId)) return null;
  const visibleDocuments = await documentsForStudent(student, true);
  return (
    visibleDocuments.find(
      (document) => document._id.toString() === documentId,
    ) || null
  );
}

// Returns the signed-in student's profile fields for the dashboard and profile UI.
router.get("/me", auth, allow("STUDENT"), async (req, res) => {
  res.json(await User.findById(req.user.id).select("-passwordHash"));
});

// Returns the student's lecture attendance with populated subject and timetable labels.
router.get("/attendance", auth, allow("STUDENT"), async (req, res) => {
  const student = await User.findById(req.user.id);
  const semester = student.semester || 1;
  const subjects = await Subject.find({
    section: student.section,
    $or: [
      { semester },
      ...(semester === 1 ? [{ semester: { $exists: false } }] : []),
    ],
  }).select("_id");
  res.json(
    await Attendance.find({
      studentId: req.user.id,
      subjectId: { $in: subjects.map((subject) => subject._id) },
    })
      .populate("subjectId", "name code semester")
      .populate("timetableId", "day startTime endTime section semester")
      .sort({ date: -1, createdAt: 1 }),
  );
});

// Calculates present totals and percentages per subject for the student dashboard.
router.get("/attendance/summary", auth, allow("STUDENT"), async (req, res) => {
  const student = await User.findById(req.user.id);
  const semester = student.semester || 1;
  const subjects = await Subject.find({
    section: student.section,
    $or: [
      { semester },
      ...(semester === 1 ? [{ semester: { $exists: false } }] : []),
    ],
  });
  const rows = await Attendance.find({ studentId: req.user.id });
  res.json(
    subjects.map((s) => {
      const r = rows.filter((x) => x.subjectId.toString() === s._id.toString());
      const present = r.filter((x) => x.status === "PRESENT").length;
      return {
        subject: s.name,
        code: s.code,
        total: r.length,
        present,
        percentage: r.length ? Math.round((present * 100) / r.length) : 0,
      };
    }),
  );
});

// Returns the authenticated student's exam marks for the results page.
router.get("/marks", auth, allow("STUDENT"), async (req, res) => {
  res.json(
    await Mark.find({ studentId: req.user.id }).sort({
      examName: 1,
      subjectCode: 1,
    }),
  );
});

// Returns notices addressed to all students or the current student's section.
router.get("/notices", auth, allow("STUDENT"), async (req, res) => {
  const user = await User.findById(req.user.id);
  res.json(
    await Notice.find({
      $or: [{ audience: "ALL" }, { audience: user.section }],
    }).sort({ createdAt: -1 }),
  );
});

// Lists event/exam document metadata visible to this student's academic cohort.
router.get("/documents", auth, allow("STUDENT"), async (req, res) => {
  const student = await User.findById(req.user.id);
  if (!student)
    return res.status(404).json({ message: "Student profile not found" });
  res.json(await documentsForStudent(student));
});

// Streams a protected document only after confirming it belongs to the student's visible set.
router.get(
  "/documents/:id/file",
  auth,
  allow("STUDENT"),
  async (req, res, next) => {
    try {
      const student = await User.findById(req.user.id);
      if (!student)
        return res.status(404).json({ message: "Student profile not found" });
      const document = await findStudentDocument(student, req.params.id);
      if (!document)
        return res.status(404).json({ message: "Document not found" });
      const filePath = path.join(documentDirectory, document.fileName);
      await fs.promises.access(filePath, fs.constants.R_OK);
      res.type(document.mimeType);
      return res.sendFile(filePath, (error) => {
        if (error && !res.headersSent) next(error);
      });
    } catch (error) {
      if (error.code === "ENOENT")
        return res.status(404).json({ message: "Document file not found" });
      return next(error);
    }
  },
);

// Returns this student's notifications newest-first for the dashboard and history page.
router.get("/notifications", auth, allow("STUDENT"), async (req, res) => {
  res.json(
    await Notification.find({ studentId: req.user.id }).sort({ createdAt: -1 }),
  );
});

// Marks all of this student's notifications as read so the dashboard can clear its list.
router.patch(
  "/notifications/read-all",
  auth,
  allow("STUDENT"),
  async (req, res) => {
    const result = await Notification.updateMany(
      { studentId: req.user.id, read: false },
      { read: true },
    );
    res.json({ updatedCount: result.modifiedCount });
  },
);

// Permanently deletes one notification only when it belongs to the signed-in student.
router.delete(
  "/notifications/:id",
  auth,
  allow("STUDENT"),
  async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid notification ID" });
    }
    const notification = await Notification.findOneAndDelete({
      _id: req.params.id,
      studentId: req.user.id,
    });
    if (!notification)
      return res.status(404).json({ message: "Notification not found" });
    res.json({ message: "Notification deleted" });
  },
);

// Marks a single owned notification as read.
router.patch(
  "/notifications/:id/read",
  auth,
  allow("STUDENT"),
  async (req, res) => {
    const n = await Notification.findOneAndUpdate(
      { _id: req.params.id, studentId: req.user.id },
      { read: true },
      { new: true },
    );
    if (!n) return res.status(404).json({ message: "Notification not found" });
    res.json(n);
  },
);

// Returns timetable entries matching the student's section and semester.
router.get("/timetable", auth, allow("STUDENT"), async (req, res) => {
  const student = await User.findById(req.user.id);
  const semester = student.semester || 1;
  res.json(
    await Timetable.find({
      section: student.section,
      $or: [
        { semester },
        ...(semester === 1 ? [{ semester: { $exists: false } }] : []),
      ],
    })
      .populate("subjectId", "name code semester")
      .populate("facultyId", "name"),
  );
});

module.exports = router;
