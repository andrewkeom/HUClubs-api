import bcrypt from "bcrypt";
import express from "express";
import jwt from "jsonwebtoken";
import * as z from "zod";
import prisma from "../lib/prisma.js";
import requireAuth from "../middleware/auth.js";
import validate from "../middleware/validation.js";

const router = express.Router();

const emailSchema = z
  .string("Email is required.")
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address."));

const registerSchema = z.strictObject({
  name: z
    .string("Name is required.")
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(100, "Name must be at most 100 characters."),
  email: emailSchema,
  password: z
    .string("Password is required.")
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password must be at most 72 characters."),
});

const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string("Password is required.").min(1, "Enter your password."),
});

function createToken(user) {
  return jwt.sign({ userId: user.id }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });
}

router.post("/register", validate(registerSchema), async (req, res) => {
  const { name, email, password } = req.body;

  const passwordHash = await bcrypt.hash(password, 10);

  try {
    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: "student",
      },
      omit: { passwordHash: true },
    });

    res.status(201).json({ token: createToken(user), user });
  } catch (err) {
    if (err.code === "P2002") {
      return res
        .status(409)
        .json({ error: "An account with this email already exists." });
    }
    throw err;
  }
});

router.post("/login", validate(loginSchema), async (req, res) => {
  const { email, password } = req.body;

  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    return res.status(401).json({ error: "Wrong email or password." });
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    return res.status(401).json({ error: "Wrong email or password." });
  }

  const { passwordHash, ...safeUser } = user;

  res.json({ token: createToken(user), user: safeUser });
});

router.get("/me", requireAuth, (req, res) => {
  res.json(req.user);
});

export default router;
