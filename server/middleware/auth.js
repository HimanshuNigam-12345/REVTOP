import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export function signAuthToken(user) {
  return jwt.sign(
    { sub: String(user.id), username: user.username },
    env.jwtSecret,
    { expiresIn: "7d" }
  );
}

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return null;
  }
  return header.slice(7).trim() || null;
}

export function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      error: "Authentication required."
    });
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(401).json({
        success: false,
        error: "Invalid authentication token."
      });
    }
    req.user = { id: userId, username: payload.username };
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      error: "Invalid or expired authentication token."
    });
  }
}

export function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const userId = Number(payload.sub);
    req.user =
      Number.isInteger(userId) && userId > 0
        ? { id: userId, username: payload.username }
        : null;
  } catch {
    req.user = null;
  }
  return next();
}
