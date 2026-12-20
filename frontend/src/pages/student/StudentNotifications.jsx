// Lists retained student notifications and deletes individual records through ownership-protected API routes.
import React, { useEffect, useState } from "react";
import api from "../../api";
import Layout from "../../components/Layout";

// Loads all retained student notifications and displays their unread/read state.
function StudentNotifications() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/student/notifications")
      .then((response) => setNotifications(response.data))
      .catch((err) =>
        setError(
          err.response?.data?.message || "Unable to load notifications.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  // Confirms permanent deletion and removes the selected notification via the student API.
  async function deleteNotification(notificationId) {
    if (!window.confirm("Delete this notification permanently?")) return;
    setError("");
    setDeletingId(notificationId);
    try {
      await api.delete(`/student/notifications/${notificationId}`);
      setNotifications((current) =>
        current.filter((notification) => notification._id !== notificationId),
      );
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to delete this notification.",
      );
    } finally {
      setDeletingId("");
    }
  }

  return (
    <Layout title="Notifications">
      {error && <div className="error" role="alert">{error}</div>}
      <section className="panel">
        <h3>Your notifications</h3>
        <p className="muted">
          Notifications cleared from your dashboard remain available here until
          you delete them.
        </p>
        {loading ? (
          <p className="muted">Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <p className="muted">No notifications to show.</p>
        ) : (
          <div className="student-notification-list">
            {notifications.map((notification) => (
              <article
                className="notice student-notification-card"
                key={notification._id}
              >
                <div className="student-notification-content">
                  <div className="student-notification-title">
                    <b>{notification.title || "Notification"}</b>
                    {!notification.read && (
                      <span className="student-notification-unread">New</span>
                    )}
                  </div>
                  <p>{notification.message}</p>
                  <small>
                    {new Date(notification.createdAt).toLocaleString()}
                  </small>
                </div>
                <button
                  className="student-notification-delete"
                  type="button"
                  onClick={() => deleteNotification(notification._id)}
                  disabled={deletingId === notification._id}
                >
                  {deletingId === notification._id ? "Deleting..." : "Delete"}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </Layout>
  );
}

export default StudentNotifications;
