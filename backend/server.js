
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const requiredEnv = ["MONGO_URI", "JWT_SECRET"];
const missingEnv = requiredEnv.filter((key) => !process.env[key]?.trim());
if (missingEnv.length) {
  console.error(
    `Missing required backend environment variable(s): ${missingEnv.join(", ")}. ` +
      "Create backend/.env using backend/.env.example and set the required values.",
  );
  process.exit(1);
}

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const mongoose = require("mongoose");
const Attendance = require("./models/Attendance");

const authRoutes = require("./routes/auth");
const adminRoutes = require("./routes/admin");
const facultyRoutes = require("./routes/faculty");
const studentRoutes = require("./routes/student");

const app = express();
app.set("trust proxy", 1);

app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  }),
);
app.use(express.json({ limit: "2mb" }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/auth", authLimiter);

// Lets deployment checks confirm that the API process is responsive.
app.get("/api/health", (req, res) =>
  res.json({ ok: true, service: "Acadexa API" }),
);

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/faculty", facultyRoutes);
app.use("/api/student", studentRoutes);

// Logs unexpected API failures and returns a consistent server-error response.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: "Internal server error" });
});

const port = process.env.PORT || 5000;
const mongoUri = process.env.MONGO_URI.trim();

// Replaces obsolete attendance indexes before the server accepts lecture-wise attendance writes.
async function prepareAttendanceIndexes() {
  const database = mongoose.connection.db;
  const hasCollection = await database
    .listCollections({ name: "attendances" }, { nameOnly: true })
    .hasNext();
  if (!hasCollection) await Attendance.createCollection();

  const collection = database.collection("attendances");
  const indexes = await collection.indexes();
  const obsoleteIndexes = indexes.filter((index) => {
    const keys = index.key || {};
    return (
      index.unique === true &&
      keys.date === 1 &&
      keys.studentId === 1 &&
      ((keys.subjectId === 1 && !("timetableId" in keys)) ||
        (keys.timetableId === 1 && !("subjectId" in keys)))
    );
  });

  for (const index of obsoleteIndexes) {
    await collection.dropIndex(index.name);
    console.warn(
      `Replaced obsolete attendance index "${index.name}" for lecture-wise attendance.`,
    );
  }

  await Attendance.init();
}

// Opens MongoDB, prepares attendance indexes, then starts listening for API requests.
mongoose
  .connect(mongoUri)
  .then(async () => {
    console.log("MongoDB connected");
    await prepareAttendanceIndexes();
    app.listen(port, () => console.log(`Acadexa API running on port ${port}`));
  })
  .catch((err) => {
    console.error("MongoDB setup failed:", err.message);
    process.exit(1);
  });
