export function readId(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return null;
  }
  return id;
}

export function isOfficerOf(user, clubId) {
  return user.role === "officer" && user.clubId === clubId;
}
