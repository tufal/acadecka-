// Shared signed-in application shell: role-based navigation, page heading, profile shortcut, and logout.
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getStoredUser } from "./Auth";

// Renders shared navigation and page chrome around each authenticated screen.
function Layout({ children, title, notificationAction, notificationLabel }) {
  const nav = useNavigate();
  const u = getStoredUser();
  const [menuOpen, setMenuOpen] = useState(false);

  function closeMenu() {
    setMenuOpen(false);
  }

  // Clears the browser session and sends the user back to the public landing page.
  function logout() {
    setMenuOpen(false);
    localStorage.removeItem("acadexa_token");
    localStorage.removeItem("acadexa_user");
    nav("/");
  }
  return (
    <>
     
      {menuOpen && (
        <button
          className="mobile-nav-backdrop"
          type="button"
          aria-label="Close navigation menu"
          onClick={closeMenu}
        />
      )}
      <div className="app">
      <aside className={menuOpen ? "mobile-open" : ""}>
        <div className="logo">Acadexa</div>
        <div className="role">{u?.role}</div>
        <nav>
          {u?.role === "ADMIN" && (
            <>
              <Link to="/admin">Dashboard</Link>
              <Link to="/admin/students">Student Accounts</Link>
              <Link to="/admin/faculty">Faculty Accounts</Link>
              <Link to="/admin/subjects">Subjects</Link>
              <Link to="/admin/timetable">Timetable</Link>
              <Link to="/admin/documents">Events & Documents</Link>
              <Link to="/admin/attendance">Attendance & Results</Link>
              <Link to="/admin/import">Excel Import</Link>
            </>
          )}
          {u?.role === "FACULTY" && (
            <>
              <Link to="/faculty">Dashboard</Link>
              <Link to="/faculty/attendance">Take Attendance</Link>
              <Link to="/faculty/attendance-summary">Daily Attendance Summary</Link>
              <Link to="/faculty/profile">My Profile</Link>
            </>
          )}
          {u?.role === "STUDENT" && (
            <>
              <Link to="/student">Dashboard</Link>
              <Link to="/student/notifications">Notifications</Link>
              <Link to="/student/attendance">Attendance</Link>
              <Link to="/student/marks">Results</Link>
              <Link to="/student/timetable">Timetable</Link>
              <Link to="/student/documents">Events & Timetables</Link>
              <Link to="/student/profile">My Profile</Link>
            </>
          )}
        </nav>
        <button className="logout" onClick={logout}>
          Logout
        </button>
      </aside>
      <main>
        <header>
          <div>
            <h2>{title}</h2>
            <span className="muted">{u?.name}</span>
          </div>
          <div className="header-actions">
            {(u?.role === "STUDENT" || u?.role === "FACULTY") && (
              <Link
                className="profile-shortcut"
                to={`/${u.role.toLowerCase()}/profile`}
                aria-label="Open my profile"
                title="My profile"
              >
                <span aria-hidden="true">
                  {u?.name?.trim()?.charAt(0)?.toUpperCase() || "A"}
                </span>
                <small>My profile</small>
              </Link>
            )}
            {notificationAction ? (
              <button
                className="bell bell-button"
                type="button"
                onClick={notificationAction}
                aria-label={notificationLabel || "Open notifications"}
                title={notificationLabel || "Open notifications"}
              >
                🔔
              </button>
            ) : (
              <div className="bell" aria-hidden="true">🔔</div>
            )}
          </div>
        </header>
        {children}
      </main>
      </div>
    </>
  );
}

export default Layout;
