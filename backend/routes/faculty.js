// Faculty APIs provide assigned schedules/sections and persist attendance, holiday closures, and absence alerts.
const router = require("express").Router();
const mongoose = require("mongoose");
const { auth, allow } = require("../middleware/auth");
const User = require("../models/User");
const Subject = require("../models/Subject");
const Attendance = require("../models/Attendance");
const ClassHoliday = require("../models/ClassHoliday");
const Timetable = require("../models/Timetable");
const Notification = require("../models/Notification");

// Parses a strict YYYY-MM-DD calendar date into UTC without accepting invalid rollover dates.
function parseDateOnly(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.toISOString().slice(0, 10) === value ? date : null;
}

// Sends rejected async faculty handlers to the shared Express error middleware.
function asyncRoute(handler) {
  return (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
}

// Converts a calendar date to the weekday name used in timetable records.
function weekdayFor(date) {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    timeZone: "UTC",
  });
}

// Returns the signed-in faculty profile for the faculty dashboard.
router.get("/me", auth, allow("FACULTY"), async (req, res) => {
  res.json(await User.findById(req.user.id).select("-passwordHash"));
});

// Lists subjects currently assigned to the signed-in faculty member.
router.get("/subjects", auth, allow("FACULTY"), async (req, res) => {
  res.json(await Subject.find({ facultyId: req.user.id }));
});

// Returns today's timetable classes for the faculty dashboard.
router.get("/today", auth, allow("FACULTY"), async (req, res) => {
  const day = new Date().toLocaleDateString("en-US", { weekday: "long" });
  const rows = await Timetable.find({ facultyId: req.user.id, day }).populate(
    "subjectId",
    "name code semester",
  );
  res.json(rows);
});

// Returns scheduled lectures for a requested date so faculty can choose a class.
router.get(
  "/schedule/:date",
  auth,
  allow("FACULTY"),
  asyncRoute(async (req, res) => {
    const date = parseDateOnly(req.params.date);
    if (!date)
      return res.status(400).json({ message: "Enter a valid schedule date" });
    const rows = await Timetable.find({
      facultyId: req.user.id,
      day: weekdayFor(date),
    })
      .populate("subjectId", "name code semester")
      .sort({ startTime: 1 });
    res.json(rows);
  }),
);

// Aggregates assigned cohorts, today's classes, and attendance totals for the faculty overview.
router.get("/overview", auth, allow("FACULTY"), async (req, res) => {
  const day = new Date().toLocaleDateString("en-US", { weekday: "long" });
  const subjects = await Subject.find({ facultyId: req.user.id })
    .populate("facultyId", "name employeeId")
    .sort({ section: 1, semester: 1, code: 1 });
  const cohorts = [
    ...new Map(
      subjects.map((subject) => [
        `${subject.section}:${subject.semester || 1}`,
        {
          section: subject.section,
          semester: subject.semester || 1,
        },
      ]),
    ).values(),
  ];
  const cohortFilter = cohorts.length
    ? {
        role: "STUDENT",
        active: true,
        $or: cohorts.map(({ section, semester }) => ({
          section,
          $or: [
            { semester },
            ...(semester === 1
              ? [{ semester: { $exists: false } }]
              : []),
          ],
        })),
      }
    : { _id: { $exists: false } };

  const [today, students, attendance] = await Promise.all([
    Timetable.find({ facultyId: req.user.id, day })
      .populate("subjectId", "name code semester")
      .sort({ startTime: 1 }),
    User.countDocuments(cohortFilter),
    Attendance.aggregate([
      { $match: { facultyId: new mongoose.Types.ObjectId(req.user.id) } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          present: {
            $sum: { $cond: [{ $eq: ["$status", "PRESENT"] }, 1, 0] },
          },
          absent: {
            $sum: { $cond: [{ $eq: ["$status", "ABSENT"] }, 1, 0] },
          },
        },
      },
    ]),
  ]);
  const attendanceSummary = attendance[0] || {
    total: 0,
    present: 0,
    absent: 0,
  };

  res.json({
    subjects,
    today,
    students,
    attendance: {
      ...attendanceSummary,
      percentage: attendanceSummary.total
        ? Math.round(
            (attendanceSummary.present / attendanceSummary.total) * 100,
          )
        : 0,
    },
  });
});

// Summarizes saved attendance for one date by lecture and section for the faculty report page.
router.get(
  "/attendance/daily/:date",
  auth,
  allow("FACULTY"),
  asyncRoute(async (req, res) => {
    const attendanceDate = parseDateOnly(req.params.date);
    if (!attendanceDate)
      return res.status(400).json({ message: "Enter a valid attendance date" });

    const records = await Attendance.find({
      facultyId: req.user.id,
      date: {
        $gte: attendanceDate,
        $lt: new Date(attendanceDate.getTime() + 24 * 60 * 60 * 1000),
      },
    })
      .populate("timetableId", "startTime endTime semester")
      .populate("subjectId", "name code semester")
      .sort({ section: 1, lectureTime: 1 });

    const lecturesById = new Map();
    for (const record of records) {
      const timetableId = record.timetableId?._id?.toString();
      const key = timetableId || `${record.section}:${record.subjectId?._id}`;
      const lecture = lecturesById.get(key) || {
        timetableId: timetableId || null,
        section: record.section,
        semester:
          record.timetableId?.semester || record.subjectId?.semester || 1,
        subject: record.subjectId?.name || "Subject",
        subjectCode: record.subjectId?.code || "",
        time:
          record.timetableId?.startTime && record.timetableId?.endTime
            ? `${record.timetableId.startTime}–${record.timetableId.endTime}`
            : record.lectureTime || "—",
        total: 0,
        present: 0,
        absent: 0,
      };

      lecture.total += 1;
      if (record.status === "PRESENT") lecture.present += 1;
      if (record.status === "ABSENT") lecture.absent += 1;
      lecturesById.set(key, lecture);
    }

    const lectures = [...lecturesById.values()];
    res.json({
      date: req.params.date,
      sections: new Set(lectures.map((lecture) => lecture.section)).size,
      totalLectures: lectures.length,
      total: lectures.reduce((total, lecture) => total + lecture.total, 0),
      present: lectures.reduce((total, lecture) => total + lecture.present, 0),
      absent: lectures.reduce((total, lecture) => total + lecture.absent, 0),
      lectures,
    });
  }),
);

// Lists active students in a section the faculty member is assigned to teach.
router.get("/students/:section", auth, allow("FACULTY"), async (req, res) => {
  const subject = await Subject.findOne({
    facultyId: req.user.id,
    section: req.params.section,
  });
  if (!subject)
    return res
      .status(403)
      .json({ message: "You are not assigned to this section" });
  const students = await User.find({
    role: "STUDENT",
    section: req.params.section,
    active: true,
    $or: [
      { semester: subject.semester || 1 },
      ...((subject.semester || 1) === 1
        ? [{ semester: { $exists: false } }]
        : []),
    ],
  })
    .select("-passwordHash")
    .sort({ enrollmentNo: 1 });
  res.json({ subject, students });
});

// Saves validated per-student statuses; holiday dates are rejected before records can affect attendance totals.
router.post(
  "/attendance",
  auth,
  allow("FACULTY"),
  asyncRoute(async (req, res) => {
    const { date, timetableId, records } = req.body;
    const attendanceDate = parseDateOnly(date);
    if (
      !attendanceDate ||
      !mongoose.isValidObjectId(timetableId) ||
      !Array.isArray(records) ||
      records.length === 0
    )
      return res.status(400).json({ message: "Invalid attendance payload" });

    const timetable = await Timetable.findOne({
      _id: timetableId,
      facultyId: req.user.id,
      day: weekdayFor(attendanceDate),
    }).populate("subjectId", "name code semester");
    if (!timetable || !timetable.subjectId)
      return res.status(403).json({
        message: "This lecture is not on your timetable for the selected day",
      });
    if (await ClassHoliday.exists({ date: attendanceDate, timetableId }))
      return res.status(409).json({
        message: "This lecture is marked as a holiday and cannot take attendance",
      });
    const subject = timetable.subjectId;
    const subjectId = subject._id;
    const { section } = timetable;

    const studentIds = records.map((record) => record?.studentId);
    if (
      records.some(
        (record) =>
          !record ||
          !mongoose.isValidObjectId(record.studentId) ||
          !["PRESENT", "ABSENT"].includes(record.status),
      ) ||
      new Set(studentIds).size !== studentIds.length
    ) {
      return res.status(400).json({
        message: "Attendance records contain invalid or duplicate students",
      });
    }

    const students = await User.find({
      _id: { $in: studentIds },
      role: "STUDENT",
      section,
      active: true,
      $or: [
        { semester: subject.semester || 1 },
        ...((subject.semester || 1) === 1
          ? [{ semester: { $exists: false } }]
          : []),
      ],
    }).select("_id");
    if (students.length !== studentIds.length)
      return res.status(400).json({
        message:
          "Attendance can only be recorded for active students in your section",
      });

    const ops = records.map((record) => ({
      updateOne: {
        filter: {
          date: attendanceDate,
          studentId: record.studentId,
          timetableId,
        },
        update: {
          $set: {
            date: attendanceDate,
            studentId: record.studentId,
            subjectId,
            timetableId,
            facultyId: req.user.id,
            section,
            status: record.status,
            lectureTime: `${timetable.startTime}–${timetable.endTime}`,
          },
        },
        upsert: true,
      },
    }));
    try {
      await Attendance.bulkWrite(ops);
    } catch (error) {
      if (error?.code === 11000)
        return res.status(409).json({
          message:
            "Attendance was updated at the same time. Reload the student list and try again.",
        });
      throw error;
    }

    const formattedDate = attendanceDate.toLocaleDateString("en-GB", {
      timeZone: "UTC",
    });
    const lectureLabel = `${timetable.startTime}–${timetable.endTime}`;
    const alertMessage = `You were marked absent in ${subject.name} (${lectureLabel}) on ${formattedDate}.`;
    const allStudentIds = records.map((record) => record.studentId);
    const absentIds = records
      .filter((record) => record.status === "ABSENT")
      .map((record) => record.studentId);
    let notificationWarning;
    try {
      if (allStudentIds.length) {
        await Notification.deleteMany({
          studentId: { $in: allStudentIds },
          type: "ATTENDANCE",
          title: "Attendance Alert",
          message: alertMessage,
        });
      }
      if (absentIds.length) {
        await Notification.insertMany(
          absentIds.map((studentId) => ({
            studentId,
            type: "ATTENDANCE",
            title: "Attendance Alert",
            message: alertMessage,
          })),
        );
      }
    } catch (error) {
      console.error(
        "Attendance saved, but alert notifications could not be updated:",
        error,
      );
      notificationWarning =
        "Attendance was saved, but some student alert notifications could not be updated.";
    }
    res.json({
      message: "Attendance saved",
      count: records.length,
      present: records.filter((record) => record.status === "PRESENT").length,
      absent: absentIds.length,
      ...(notificationWarning ? { warning: notificationWarning } : {}),
    });
  }),
);

// Records a cancelled lecture and removes its existing attendance and matching absence alerts.
router.post(
  "/attendance/holiday",
  auth,
  allow("FACULTY"),
  asyncRoute(async (req, res) => {
    const { date, timetableId } = req.body;
    const attendanceDate = parseDateOnly(date);
    if (!attendanceDate || !mongoose.isValidObjectId(timetableId))
      return res
        .status(400)
        .json({ message: "Invalid holiday date or timetable class" });

    const timetable = await Timetable.findOne({
      _id: timetableId,
      facultyId: req.user.id,
      day: weekdayFor(attendanceDate),
    }).populate("subjectId", "name");
    if (!timetable || !timetable.subjectId)
      return res.status(403).json({
        message: "This lecture is not on your timetable for the selected day",
      });

    try {
      await ClassHoliday.updateOne(
        { date: attendanceDate, timetableId },
        {
          $setOnInsert: {
            date: attendanceDate,
            timetableId,
            facultyId: req.user.id,
            section: timetable.section,
          },
        },
        { upsert: true },
      );
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }

    const dateEnd = new Date(attendanceDate.getTime() + 24 * 60 * 60 * 1000);
    const attendanceRows = await Attendance.find({
      timetableId,
      date: { $gte: attendanceDate, $lt: dateEnd },
      status: "ABSENT",
    }).select("studentId");
    await Attendance.deleteMany({
      timetableId,
      date: { $gte: attendanceDate, $lt: dateEnd },
    });

    if (attendanceRows.length) {
      const formattedDate = attendanceDate.toLocaleDateString("en-GB", {
        timeZone: "UTC",
      });
      const lectureLabel = `${timetable.startTime}–${timetable.endTime}`;
      const alertMessage = `You were marked absent in ${timetable.subjectId.name} (${lectureLabel}) on ${formattedDate}.`;
      await Notification.deleteMany({
        studentId: { $in: attendanceRows.map((row) => row.studentId) },
        type: "ATTENDANCE",
        title: "Attendance Alert",
        message: alertMessage,
      });
    }

    res.json({ message: "Lecture marked as a holiday; attendance excluded." });
  }),
);

// Reopens a cancelled lecture so faculty can load the roster and submit attendance again.
router.delete(
  "/attendance/holiday/:timetableId/:date",
  auth,
  allow("FACULTY"),
  asyncRoute(async (req, res) => {
    const { timetableId } = req.params;
    const attendanceDate = parseDateOnly(req.params.date);
    if (!attendanceDate || !mongoose.isValidObjectId(timetableId))
      return res
        .status(400)
        .json({ message: "Invalid holiday date or timetable class" });

    const timetable = await Timetable.findOne({
      _id: timetableId,
      facultyId: req.user.id,
      day: weekdayFor(attendanceDate),
    });
    if (!timetable)
      return res.status(403).json({
        message: "This lecture is not on your timetable for the selected day",
      });

    const result = await ClassHoliday.deleteOne({
      date: attendanceDate,
      timetableId,
      facultyId: req.user.id,
    });
    if (!result.deletedCount)
      return res.status(404).json({ message: "Lecture holiday not found" });
    res.json({ message: "Lecture holiday removed. You can now record attendance." });
  }),
);

// Loads the roster and prior statuses together with the holiday flag for the faculty attendance screen.
router.get(
  "/attendance/lecture/:timetableId/:date",
  auth,
  allow("FACULTY"),
  asyncRoute(async (req, res) => {
    const { timetableId } = req.params;
    const attendanceDate = parseDateOnly(req.params.date);
    if (!attendanceDate || !mongoose.isValidObjectId(timetableId))
      return res
        .status(400)
        .json({ message: "Invalid attendance date or timetable class" });

    const timetable = await Timetable.findOne({
      _id: timetableId,
      facultyId: req.user.id,
      day: weekdayFor(attendanceDate),
    }).populate("subjectId", "name code semester");
    if (!timetable || !timetable.subjectId)
      return res.status(403).json({
        message: "This lecture is not on your timetable for the selected day",
      });

    const semester = timetable.semester || 1;
    const [students, rows, holiday] = await Promise.all([
      User.find({
        role: "STUDENT",
        section: timetable.section,
        active: true,
        $or: [
          { semester },
          ...(semester === 1 ? [{ semester: { $exists: false } }] : []),
        ],
      })
        .select("name enrollmentNo")
        .sort({ enrollmentNo: 1 }),
      Attendance.find({
        timetableId,
        section: timetable.section,
        date: {
          $gte: attendanceDate,
          $lt: new Date(attendanceDate.getTime() + 24 * 60 * 60 * 1000),
        },
      }),
      ClassHoliday.exists({ timetableId, date: attendanceDate }),
    ]);
    const statusByStudent = new Map(
      rows.map((row) => [row.studentId.toString(), row.status]),
    );
    res.json({
      timetable,
      isHoliday: Boolean(holiday),
      students: students.map((student) => ({
        ...student.toObject(),
        status: statusByStudent.get(student._id.toString()) || null,
      })),
    });
  }),
);

// Legacy subject/section attendance lookup retained for existing faculty clients.
router.get(
  "/attendance/:subjectId/:section/:date",
  auth,
  allow("FACULTY"),
  async (req, res) => {
    const { subjectId, section, date } = req.params;
    const attendanceDate = parseDateOnly(date);
    if (!attendanceDate || !mongoose.isValidObjectId(subjectId))
      return res
        .status(400)
        .json({ message: "Invalid attendance date or subject" });

    const subject = await Subject.findOne({
      _id: subjectId,
      facultyId: req.user.id,
      section,
    });
    if (!subject)
      return res.status(403).json({ message: "Unauthorized subject" });
    const students = await User.find({
      role: "STUDENT",
      section,
      active: true,
      $or: [
        { semester: subject.semester || 1 },
        ...((subject.semester || 1) === 1
          ? [{ semester: { $exists: false } }]
          : []),
      ],
    }).select("name enrollmentNo");
    const rows = await Attendance.find({
      subjectId,
      section,
      date: {
        $gte: attendanceDate,
        $lt: new Date(attendanceDate.getTime() + 24 * 60 * 60 * 1000),
      },
    });
    const map = new Map(rows.map((r) => [r.studentId.toString(), r.status]));
    // null means no attendance has been saved for this student/date/subject yet.
    res.json(
      students.map((s) => ({
        ...s.toObject(),
        status: map.get(s._id.toString()) || null,
      })),
    );
  },
);

module.exports = router;
