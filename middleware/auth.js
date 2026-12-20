import jwt from "jsonwebtoken";
import prisma from "../lib/prisma.js";

const requireAuth = async (req, res, next) => {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Please log in first." });
  }

  const token = header.slice("Bearer ".length);

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res
      .status(401)
      .json({ error: "Your login is invalid or has expired. Please log in again." });
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    omit: { passwordHash: true },
  });

  if (!user) {
    return res.status(401).json({ error: "This account no longer exists." });
  }

  req.user = user;
  next();
};

export default requireAuth;
