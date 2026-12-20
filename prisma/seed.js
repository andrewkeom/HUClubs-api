import bcrypt from "bcrypt";
import prisma from "../lib/prisma.js";
import {
  clubs,
  events,
  memberships,
  registrations,
  users,
} from "./seed-data.js";

async function main() {
  await prisma.registration.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.event.deleteMany();
  await prisma.user.deleteMany();
  await prisma.club.deleteMany();

  const clubIds = {};
  for (const club of clubs) {
    const created = await prisma.club.create({
      data: {
        name: club.name,
        category: club.category,
        description: club.description,
        meetingPlace: club.meetingPlace,
      },
    });
    clubIds[club.id] = created.id;
  }

  const userIds = {};
  for (const user of users) {
    const passwordHash = await bcrypt.hash(user.password, 10);

    let clubId = null;
    if (user.clubId) {
      clubId = clubIds[user.clubId];
    }

    const created = await prisma.user.create({
      data: {
        name: user.name,
        email: user.email,
        passwordHash: passwordHash,
        role: user.role,
        position: user.position ?? null,
        clubId: clubId,
      },
    });
    userIds[user.id] = created.id;
  }

  const eventIds = {};
  for (const event of events) {
    const created = await prisma.event.create({
      data: {
        title: event.title,
        description: event.description,
        location: event.location,
        date: new Date(event.date),
        clubId: clubIds[event.clubId],
        createdById: userIds[event.createdBy],
      },
    });
    eventIds[event.id] = created.id;
  }

  for (const membership of memberships) {
    await prisma.membership.create({
      data: {
        userId: userIds[membership.userId],
        clubId: clubIds[membership.clubId],
        status: membership.status,
        requestedAt: new Date(membership.requestedAt),
      },
    });
  }

  for (const registration of registrations) {
    await prisma.registration.create({
      data: {
        userId: userIds[registration.userId],
        eventId: eventIds[registration.eventId],
        registeredAt: new Date(registration.registeredAt),
      },
    });
  }

  console.log(
    `Seeded ${clubs.length} clubs, ${users.length} users, ${events.length} events, ` +
      `${memberships.length} memberships and ${registrations.length} registrations.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
