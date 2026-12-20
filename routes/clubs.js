import express from "express";
import { isOfficerOf, readId } from "../lib/helpers.js";
import prisma from "../lib/prisma.js";
import requireAuth from "../middleware/auth.js";

const router = express.Router();

router.use(requireAuth);

const officerSelect = {
  select: { id: true, name: true, position: true },
  orderBy: { id: "asc" },
};

const membershipWithUser = {
  id: true,
  userId: true,
  status: true,
  requestedAt: true,
  user: { select: { id: true, name: true, email: true } },
};

router.get("/", async (req, res) => {
  const where = {};

  if (req.query.search) {
    where.name = {
      contains: String(req.query.search).trim(),
      mode: "insensitive",
    };
  }

  if (req.query.category) {
    where.category = String(req.query.category);
  }

  const clubs = await prisma.club.findMany({
    where,
    include: { officers: officerSelect },
    orderBy: { name: "asc" },
  });

  res.json(clubs);
});

router.get("/:id", async (req, res) => {
  const id = readId(req);
  if (id === null) {
    return res.status(400).json({ error: "Invalid club ID." });
  }

  const club = await prisma.club.findUnique({
    where: { id },
    include: { officers: officerSelect },
  });

  if (!club) {
    return res.status(404).json({ error: "Club not found." });
  }

  const myMembership = await prisma.membership.findUnique({
    where: { userId_clubId: { userId: req.user.id, clubId: id } },
  });

  if (!isOfficerOf(req.user, id)) {
    return res.json({ ...club, myMembership });
  }

  const pendingRequests = await prisma.membership.findMany({
    where: { clubId: id, status: "pending" },
    select: membershipWithUser,
    orderBy: { requestedAt: "asc" },
  });

  const members = await prisma.membership.findMany({
    where: { clubId: id, status: "approved" },
    select: membershipWithUser,
    orderBy: { requestedAt: "asc" },
  });

  res.json({ ...club, myMembership, pendingRequests, members });
});

router.post("/:id/memberships", async (req, res) => {
  const id = readId(req);
  if (id === null) {
    return res.status(400).json({ error: "Invalid club ID." });
  }

  if (req.user.role !== "student") {
    return res
      .status(403)
      .json({ error: "Only students can request to join a club." });
  }

  const club = await prisma.club.findUnique({ where: { id } });
  if (!club) {
    return res.status(404).json({ error: "Club not found." });
  }

  const existing = await prisma.membership.findUnique({
    where: { userId_clubId: { userId: req.user.id, clubId: id } },
  });

  if (existing && existing.status === "pending") {
    return res
      .status(409)
      .json({ error: "You already sent a request to this club." });
  }

  if (existing && existing.status === "approved") {
    return res
      .status(409)
      .json({ error: "You are already a member of this club." });
  }

  if (existing) {
    const updated = await prisma.membership.update({
      where: { id: existing.id },
      data: { status: "pending", requestedAt: new Date() },
    });
    return res.json(updated);
  }

  try {
    const membership = await prisma.membership.create({
      data: { userId: req.user.id, clubId: id },
    });
    res.status(201).json(membership);
  } catch (err) {
    if (err.code === "P2002") {
      return res
        .status(409)
        .json({ error: "You already sent a request to this club." });
    }
    throw err;
  }
});

export default router;
