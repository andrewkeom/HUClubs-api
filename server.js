import "dotenv/config";
import express from "express";
import auth from "./routes/auth.js";
import clubs from "./routes/clubs.js";
import events from "./routes/events.js";
import memberships from "./routes/memberships.js";

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is missing. Add it to your .env file.");
}

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.use((req, res, next) => {
  res.on("finish", () => {
    console.log(req.method, req.originalUrl, res.statusCode);
  });
  next();
});

app.use("/auth", auth);
app.use("/clubs", clubs);
app.use("/events", events);
app.use("/memberships", memberships);

app.get("/", (req, res) => {
  res.status(200).json({
    message: "HU Clubs API is running!",
  });
});

app.use((req, res) => {
  res.status(404).json({
    error: "Route not found.",
  });
});

app.use((err, req, res, next) => {
  console.error(err);

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      error: "Invalid JSON in request body.",
    });
  }

  res.status(500).json({
    error: "Something went wrong.",
  });
});

app.listen(PORT, () => {
  console.log("Server is running on port", PORT);
});
