const express = require("express");
const User = require("../models/User");
const GameRoom = require("../models/GameRoom")
const verifyToken = require("../middleware/verifyToken");

const router = express.Router();

router.get("/", verifyToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;

    const user = await User.findById(userId).select(
      "username xp rank stats"
    );

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    const matches = await GameRoom.find({
      "players.userId": userId,
      status: "finished"
    })
      .select("players winnerId endedAt roomCode")
      .sort({ endedAt: -1 })
      .limit(3);

    const recentMatches = matches.map((match) => {
      const player = match.players.find(
        (item) => String(item.userId) === String(userId)
      );

      return {
        matchId: match._id,
        roomCode: match.roomCode,
        result:
          String(match.winnerId) === String(userId) ? "Won" : "Lost",
        score: player?.score || 0,
        coins: player?.coins || 0,
        endedAt: match.endedAt
      };
    });

    const activeGames = await GameRoom.find({
      "players.userId": userId,
      status: { $in: ["waiting", "active"] }
    }).select("_id roomCode status");

    res.status(200).json({
      username: user.username,
      xp: user.xp,
      rank: user.rank,
      coinsWon: user.stats?.coinsWon || 0,
      recentMatches,
      activeGames
    });
  } catch (error) {
    console.error("Dashboard error:", error);

    res.status(500).json({
      message: "Unable to load dashboard"
    });
  }
});

module.exports = router;
