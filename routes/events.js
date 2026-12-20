import express from "express";
import * as z from "zod";
import { isOfficerOf, readId } from "../lib/helpers.js";
import prisma from "../lib/prisma.js";
import requireAuth from "../middleware/auth.js";
import validate from "../middleware/validation.js";

const router = express.Router();

router.use(requireAuth);

const futureDate = z
  .iso.datetime({ offset: true, error: "Enter a valid date and time." })
  .refine((value) => new Date(value) > new Date(), {
    error: "The event date must be in the future.",
  });

const createSchema = z.strictObject({
  title: z
    .string("Title is required.")
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(100, "Title must be at most 100 characters."),
  description: z
    .string("Description is required.")
    .trim()
    .min(10, "Description must be at least 10 characters.")
    .max(1000, "Description must be at most 1000 characters."),
  location: z
    .string("Location is required.")
    .trim()
    .min(1, "Location is required.")
    .max(100, "Location must be at most 100 characters."),
  date: futureDate,
});

const updateSchema = createSchema
  .partial()
  .refine((data) => {
    return Object.keys(data).length > 0;
  }, { error: "Send at least one field to update" });

const eventInclude = {
  club: { select: { id: true, name: true } },
  _count: { select: { registrations: true } },
};

router.get("/", async (req, res) => {
  const where = {};

  if (req.query.clubId !== undefined) {
    const clubId = Number(req.query.clubId);
    if (!Number.isInteger(clubId) || clubId < 1) {
      return res.status(400).json({ error: "Invalid club ID." });
    }
    where.clubId = clubId;
  }

  if (req.query.search) {
    const search = String(req.query.search).trim();
    where.OR = [
      { title: { contains: search, mode: "insensitive" } },
      { location: { contains: search, mode: "insensitive" } },
      { club: { name: { contains: search, mode: "insensitive" } } },
    ];
  }

  const events = await prisma.event.findMany({
    where,
    include: {
      ...eventInclude,
      registrations: {
        where: { userId: req.user.id },
        select: { id: true },
      },
    },
    orderBy: { date: "asc" },
  });

  const result = events.map((event) => {
    const { registrations, ...details } = event;
    return { ...details, isRegistered: registrations.length > 0 };
  });

  res.json(result);
});

router.get("/:id", async (req, res) => {
  const id = readId(req);
  if (id === null) {
    return res.status(400).json({ error: "Invalid event ID." });
  }

  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      ...eventInclude,
      registrations: {
        select: {
          id: true,
          userId: true,
          registeredAt: true,
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { registeredAt: "asc" },
      },
    },
  });

  if (!event) {
    return res.status(404).json({ error: "Event not found." });
  }

  const isRegistered = event.registrations.some((registration) => {
    return registration.userId === req.user.id;
  });

  const { registrations, ...details } = event;

  if (isOfficerOf(req.user, event.clubId)) {
    return res.json({ ...details, isRegistered, registrations });
  }

  res.json({ ...details, isRegistered });
});

router.post("/", validate(createSchema), async (req, res) => {
  if (req.user.role !== "officer" || !req.user.clubId) {
    return res
      .status(403)
      .json({ error: "Only club officers can create events." });
  }

  const { title, description, location, date } = req.body;

  const event = await prisma.event.create({
    data: {
      title,
      description,
      location,
      date: new Date(date),
      clubId: req.user.clubId,
      createdById: req.user.id,
    },
    include: eventInclude,
  });

  res.status(201).json(event);
});

router.patch("/:id", validate(updateSchema), async (req, res) => {
  const id = readId(req);
  if (id === null) {
    return res.status(400).json({ error: "Invalid event ID." });
  }

  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) {
    return res.status(404).json({ error: "Event not found." });
  }

  if (!isOfficerOf(req.user, event.clubId)) {
    return res
      .status(403)
      .json({ error: "You can only edit your own club's events." });
  }

  const data = { ...req.body };
  if (data.date !== undefined) {
    data.date = new Date(data.date);
  }

  const updated = await prisma.event.update({
    where: { id },
    data,
    include: eventInclude,
  });

  res.json(updated);
});

router.delete("/:id", async (req, res) => {
  const id = readId(req);
  if (id === null) {
    return res.status(400).json({ error: "Invalid event ID." });
  }

  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) {
    return res.status(404).json({ error: "Event not found." });
  }

  if (!isOfficerOf(req.user, event.clubId)) {
    return res
      .status(403)
      .json({ error: "You can only delete your own club's events." });
  }

  await prisma.event.delete({ where: { id } });

  res.status(204).end();
});

router.post("/:id/registration", async (req, res) => {
  const id = readId(req);
  if (id === null) {
    return res.status(400).json({ error: "Invalid event ID." });
  }

  if (req.user.role !== "student") {
    return res
      .status(403)
      .json({ error: "Only students can register for events." });
  }

  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) {
    return res.status(404).json({ error: "Event not found." });
  }

  if (event.date <= new Date()) {
    return res
      .status(400)
      .json({ error: "You can't register for a past event." });
  }

  try {
    const registration = await prisma.registration.create({
      data: { userId: req.user.id, eventId: id },
    });
    res.status(201).json(registration);
  } catch (err) {
    if (err.code === "P2002") {
      return res
        .status(409)
        .json({ error: "You are already registered for this event." });
    }
    throw err;
  }
});

router.delete("/:id/registration", async (req, res) => {
  const id = readId(req);
  if (id === null) {
    return res.status(400).json({ error: "Invalid event ID." });
  }

  const registration = await prisma.registration.findUnique({
    where: { userId_eventId: { userId: req.user.id, eventId: id } },
  });

  if (!registration) {
    return res
      .status(404)
      .json({ error: "You are not registered for this event." });
  }

  await prisma.registration.delete({ where: { id: registration.id } });

  res.status(204).end();
});

export default router;
