import express from "express";
import * as z from "zod";
import { isOfficerOf, readId } from "../lib/helpers.js";
import prisma from "../lib/prisma.js";
import requireAuth from "../middleware/auth.js";
import validate from "../middleware/validation.js";

const router = express.Router();

router.use(requireAuth);

const statusSchema = z.strictObject({
  status: z.enum(["approved", "rejected"], {
    error: "Status must be approved or rejected.",
  }),
});

router.get("/me", async (req, res) => {
  const memberships = await prisma.membership.findMany({
    where: { userId: req.user.id },
    include: { club: { select: { id: true, name: true } } },
    orderBy: { requestedAt: "desc" },
  });

  res.json(memberships);
});

router.patch("/:id", validate(statusSchema), async (req, res) => {
  const id = readId(req);
  if (id === null) {
    return res.status(400).json({ error: "Invalid membership ID." });
  }

  const membership = await prisma.membership.findUnique({ where: { id } });
  if (!membership) {
    return res.status(404).json({ error: "Request not found." });
  }

  if (!isOfficerOf(req.user, membership.clubId)) {
    return res
      .status(403)
      .json({ error: "You can only handle requests for your own club." });
  }

  if (membership.status !== "pending") {
    return res
      .status(409)
      .json({ error: "This request has already been handled." });
  }

  const updated = await prisma.membership.update({
    where: { id },
    data: { status: req.body.status },
  });

  res.json(updated);
});

router.delete("/:id", async (req, res) => {
  const id = readId(req);
  if (id === null) {
    return res.status(400).json({ error: "Invalid membership ID." });
  }

  const membership = await prisma.membership.findUnique({ where: { id } });
  if (!membership) {
    return res.status(404).json({ error: "Membership not found." });
  }

  const isOwner = membership.userId === req.user.id;
  if (!isOwner && !isOfficerOf(req.user, membership.clubId)) {
    return res
      .status(403)
      .json({ error: "You can't remove someone else's membership." });
  }

  await prisma.membership.delete({ where: { id } });

  res.status(204).end();
});

export default router;
