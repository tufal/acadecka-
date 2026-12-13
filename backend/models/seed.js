// Seeds initial campus users and sample academic data used to initialize a development database.
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("./User");
const Subject = require("./Subject");

const sections = {
  BCA: [
    ["BCA101", "Programming in C"],
    ["BCA102", "Database Management"],
    ["BCA103", "Web Development"],
    ["BCA104", "Computer Networks"],
    ["BCA105", "Software Engineering"],
  ],
  MBA: [
    ["MBA101", "Management Principles"],
    ["MBA102", "Marketing Management"],
    ["MBA103", "Financial Management"],
    ["MBA104", "Human Resource Management"],
    ["MBA105", "Business Analytics"],
  ],
  BSC: [
    ["BSC101", "Mathematics"],
    ["BSC102", "Physics"],
    ["BSC103", "Chemistry"],
    ["BSC104", "Computer Science"],
    ["BSC105", "Statistics"],
  ],
};

// Connects to MongoDB and inserts missing demo accounts and starter subjects without overwriting existing data.
(async () => {
  if (!process.env.MONGO_URI?.trim()) {
    throw new Error(
      "MONGO_URI is missing. Create backend/.env using backend/.env.example.",
    );
  }
  await mongoose.connect(process.env.MONGO_URI.trim());

  // Hashes demo account passwords using the same cost factor as admin-created accounts.
  const hash = async (p) => bcrypt.hash(p, 12);

  await User.findOneAndUpdate(
    { email: "admin@acadexa.local" },
    {
      $set: {
        name: "Acadexa Admin",
        passwordHash: await hash("Admin@12345"),
        role: "ADMIN",
        active: true,
        failedLoginAttempts: 0,
      },
      $unset: { loginBlockedUntil: 1 },
    },
    { upsert: true, new: true },
  );

  for (const section of Object.keys(sections)) {
    for (let i = 0; i < 5; i++) {
      const faculty = await User.findOneAndUpdate(
        { email: `faculty.${section.toLowerCase()}${i + 1}@acadexa.local` },
        {
          $set: {
            name: `${section} Faculty ${i + 1}`,
            passwordHash: await hash("Faculty@12345"),
            role: "FACULTY",
            employeeId: `${section}-F${i + 1}`,
            section,
            active: true,
            failedLoginAttempts: 0,
          },
          $unset: { loginBlockedUntil: 1 },
        },
        { upsert: true, new: true },
      );
      const [code, name] = sections[section][i];
      await Subject.findOneAndUpdate(
        { code },
        {
          $setOnInsert: {
            name,
            section,
            semester: 1,
            facultyId: faculty._id,
          },
        },
        { upsert: true, new: true },
      );
    }
  }

  await User.findOneAndUpdate(
    { email: "student.bca@acadexa.local" },
    {
      $set: {
        name: "Demo Student",
        passwordHash: await hash("Student@12345"),
        role: "STUDENT",
        active: true,
        enrollmentNo: "BCA001",
        section: "BCA",
        stream: "BCA",
        year: 1,
        semester: 1,
        division: "A",
        mobile: "9999999999",
        failedLoginAttempts: 0,
      },
      $unset: { loginBlockedUntil: 1 },
    },
    { upsert: true, new: true },
  );

  console.log("Seed complete.");
  console.log("Admin: admin@acadexa.local / Admin@12345");
  console.log("Faculty: faculty.bca@acadexa.local / Faculty@12345");
  console.log("Student: student.bca@acadexa.local / Student@12345");
  await mongoose.disconnect();
})();
