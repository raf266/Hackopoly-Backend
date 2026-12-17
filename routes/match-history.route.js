const express = require("express");
const mongoose = require("mongoose");
const User = require("../models/User");
const GameRoom = require("../models/GameRoom");
const verifyToken = require("../middleware/verifyToken");

const router = express.Router();

router.get("/:id/matches", verifyToken, async (req, res) => {
  try {
    const { id: playerId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(playerId)) {
      return res.status(400).json({
        message: "Invalid user ID"
      });
    }

    const user = await User.findById(playerId).select("username");

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    const matches = await GameRoom.find({
      "players.userId": playerId,
      status: "finished"
    })
      .select("roomCode players winnerId endedAt")
      .sort({ endedAt: -1 });

    const matchHistory = matches.map((match) => {
      const player = match.players.find(
        (item) => String(item.userId) === String(playerId)
      );

      return {
        matchId: match._id,
        roomCode: match.roomCode,
        result:
          String(match.winnerId) === String(playerId)
            ? "Won"
            : "Lost",
        score: player?.score || 0,
        coins: player?.coins || 0,
        finishedAt: match.endedAt
      };
    });

    res.status(200).json({
      username: user.username,
      matches: matchHistory
    });
  } catch (error) {
    console.error("Match history error:", error);

    res.status(500).json({
      message: "Unable to load match history"
    });
  }
});

module.exports = router;
