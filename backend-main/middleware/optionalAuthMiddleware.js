const jwt = require("jsonwebtoken");

// Attaches req.userId when a valid token is present, but never rejects the request.
// Used for read endpoints that behave differently for owners (private repos).
function optionalAuthMiddleware(req, res, next) {
  req.userId = null;
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : null;

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);
      req.userId = decoded.id;
    } catch (err) {
      // Invalid or expired token: treat as anonymous
    }
  }
  return next();
}

module.exports = optionalAuthMiddleware;
