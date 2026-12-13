// Displays and updates the current user's account details through the role-specific profile API.
import React, { useEffect, useState } from "react";
import api from "../api";
import Layout from "../components/Layout";
import { getStoredUser } from "../components/Auth";
import StudentPasswordReset from "../components/StudentPasswordReset";

// Loads the signed-in account and submits profile updates to the correct role-specific endpoint.
function Profile() {
  const storedUser = getStoredUser();
  const role = storedUser?.role === "FACULTY" ? "faculty" : "student";
  const [profile, setProfile] = useState(null);
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const requests = [
      api.get(`/${role}/me`),
      role === "student"
        ? Promise.all([
            api.get("/student/attendance/summary"),
            api.get("/student/marks"),
          ])
        : api.get("/faculty/overview"),
    ];
    Promise.all(requests)
      .then(([profileResponse, overviewResponse]) => {
        setProfile(profileResponse.data);
        setOverview(overviewResponse.data);
      })
      .catch((err) =>
        setError(err.response?.data?.message || "Unable to load your profile."),
      );
  }, [role]);

  const isFaculty = role === "faculty";
  const attendance = Array.isArray(overview)
    ? overview[0] || []
    : overview?.attendance || [];
  const marks = Array.isArray(overview) ? overview[1] || [] : [];
  const attendanceAverage =
    attendance.length && !isFaculty
      ? Math.round(
          attendance.reduce((total, subject) => total + subject.percentage, 0) /
            attendance.length,
        )
      : 0;

  const details = isFaculty
    ? [
        ["Employee ID", profile?.employeeId],
        ["Email", profile?.email],
        ["Faculty / Section", profile?.section],
        ["Mobile", profile?.mobile],
      ]
    : [
        ["Enrollment number", profile?.enrollmentNo],
        ["Email", profile?.email],
        ["Faculty / Section", profile?.section],
        ["Stream", profile?.stream],
        ["Year", profile?.year],
        ["Semester", profile?.semester],
        ["Division", profile?.division],
        ["Mobile", profile?.mobile],
      ];

  return (
    <Layout title="My Profile">
      {error && <div className="error" role="alert">{error}</div>}
      <section className="profile-hero">
        <div className="profile-avatar" aria-hidden="true">
          {profile?.name?.trim()?.charAt(0)?.toUpperCase() || "A"}
        </div>
        <div>
          <span className="document-kicker">{isFaculty ? "FACULTY PROFILE" : "STUDENT PROFILE"}</span>
          <h1>{profile?.name || "Loading profile..."}</h1>
          <p>{isFaculty ? "Your account and teaching overview." : "Your account and academic overview."}</p>
        </div>
      </section>

      <section className="profile-overview-grid">
        {isFaculty ? (
          <>
            <article className="profile-stat">
              <span>Assigned subjects</span>
              <strong>{overview?.subjects?.length ?? "—"}</strong>
            </article>
            <article className="profile-stat">
              <span>Students</span>
              <strong>{overview?.students ?? "—"}</strong>
            </article>
            <article className="profile-stat">
              <span>Attendance recorded</span>
              <strong>{overview?.attendance?.total ?? "—"}</strong>
            </article>
            <article className="profile-stat">
              <span>Attendance rate</span>
              <strong>{overview ? `${overview.attendance.percentage}%` : "—"}</strong>
            </article>
          </>
        ) : (
          <>
            <article className="profile-stat">
              <span>Attendance average</span>
              <strong>{overview ? `${attendanceAverage}%` : "—"}</strong>
            </article>
            <article className="profile-stat">
              <span>Subjects</span>
              <strong>{overview ? attendance.length : "—"}</strong>
            </article>
            <article className="profile-stat">
              <span>Result records</span>
              <strong>{overview ? marks.length : "—"}</strong>
            </article>
          </>
        )}
      </section>

      <section className="panel profile-details-panel">
        <div className="panel-heading">
          <div><h3>Account details</h3><p>Your registered profile information.</p></div>
        </div>
        <dl className="profile-details-grid">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || "Not provided"}</dd>
            </div>
          ))}
        </dl>
      </section>

      {!isFaculty && profile?.email && (
        <StudentPasswordReset initialEmail={profile.email} emailLocked />
      )}

      {isFaculty && overview?.subjects?.length > 0 && (
        <section className="panel">
          <h3>Assigned subjects</h3>
          <div className="profile-subject-list">
            {overview.subjects.map((subject) => (
              <span key={subject._id}>
                {subject.name} · {subject.section} · Semester {subject.semester || 1}
              </span>
            ))}
          </div>
        </section>
      )}
    </Layout>
  );
}

export default Profile;
