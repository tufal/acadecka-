// Shared signed-in application shell: role-based navigation, page heading, profile shortcut, and logout.
import { useState } from "react";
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
      <aside id="app-navigation" className={menuOpen ? "mobile-open" : ""}>
        <div className="logo">Acadexa</div>
        <div className="role">{u?.role}</div>
        <nav onClick={closeMenu}>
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
            <button
              className={`mobile-menu-toggle${menuOpen ? " is-open" : ""}`}
              type="button"
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={menuOpen}
              aria-controls="app-navigation"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span />
              <span />
              <span />
            </button>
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
      <style>{`
        .mobile-menu-toggle { display: none; }
        @media (max-width: 768px) {
          .mobile-menu-toggle {
            width: 42px; height: 42px; padding: 10px; display: inline-flex;
            flex-direction: column; justify-content: center; gap: 5px;
            border: 1px solid #dce3ed; border-radius: 12px; background: #fff;
            color: #172033; cursor: pointer; box-shadow: 0 3px 12px rgba(20, 35, 60, .08);
            transition: background .2s ease, border-color .2s ease;
          }
          .mobile-menu-toggle:hover { background: #f3f6fb; border-color: #b9c7dc; }
          .mobile-menu-toggle:focus-visible { outline: 3px solid rgba(59, 130, 246, .35); outline-offset: 2px; }
          .mobile-menu-toggle span {
            display: block; width: 20px; height: 2px; border-radius: 2px;
            background: currentColor; transition: transform .2s ease, opacity .2s ease;
          }
          .mobile-menu-toggle.is-open span:first-child { transform: translateY(7px) rotate(45deg); }
          .mobile-menu-toggle.is-open span:nth-child(2) { opacity: 0; }
          .mobile-menu-toggle.is-open span:last-child { transform: translateY(-7px) rotate(-45deg); }
          .app aside {
            position: fixed; z-index: 1001; inset: 0 auto 0 0;
            width: min(84vw, 320px); height: 100dvh; overflow-y: auto;
            display: flex; flex-direction: column;
            transform: translateX(-105%); visibility: hidden;
            transition: transform .25s ease, visibility .25s ease;
            box-shadow: 18px 0 42px rgba(13, 26, 48, .18);
            padding-bottom: max(12px, env(safe-area-inset-bottom));
          }
          .app aside.mobile-open { transform: translateX(0); visibility: visible; }
          .app aside nav { flex: 1 1 auto; }
          .app aside .logout {
            width: calc(100% - 32px);
            min-height: 46px;
            margin: auto 16px 16px;
            display: flex; align-items: center; justify-content: center;
            position: sticky; bottom: 12px;
            flex-shrink: 0;
            border: 1px solid rgba(255, 255, 255, .24);
            border-radius: 12px;
            font-size: 15px; font-weight: 700;
            cursor: pointer;
          }
          .mobile-nav-backdrop {
            position: fixed; z-index: 1000; inset: 0; width: 100%; height: 100%;
            border: 0; background: rgba(15, 23, 42, .48); backdrop-filter: blur(2px);
            cursor: pointer; animation: nav-backdrop-in .2s ease both;
          }
          @keyframes nav-backdrop-in { from { opacity: 0; } to { opacity: 1; } }
        }
        @media (prefers-reduced-motion: reduce) {
          .mobile-menu-toggle span, .app aside, .mobile-nav-backdrop { transition: none; animation: none; }
        }
      `}</style>
    </>
  );
}

export default Layout;
