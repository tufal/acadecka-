// Verifies bearer-token sessions and role access before requests reach protected admin/faculty/student routes.
const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Verifies the bearer token and rechecks that its account is active and still has the same role.
function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token)
    return res.status(401).json({ message: "Authentication required" });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Invalid or expired session" });
  }

  return User.findById(req.user.id)
    .select("role active")
    .then((user) => {
      if (!user || !user.active || user.role !== req.user.role)
        return res.status(401).json({ message: "This account is no longer active" });
      next();
    })
    .catch(next);
}

// Creates route middleware that permits only the listed account roles.
function allow(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    next();
  };
}

module.exports = { auth, allow };
