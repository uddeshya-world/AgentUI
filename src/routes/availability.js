import { Router } from "express";
import { getAvailability } from "../data/rooms.js";

const router = Router();

router.get("/availability", (req, res) => {
  const { checkIn, checkOut } = req.query;
  const result = getAvailability(checkIn, checkOut);
  if (result.error) {
    return res.status(400).json({
      error: "invalid_request",
      message: result.message,
    });
  }
  res.json(result);
});

export default router;
