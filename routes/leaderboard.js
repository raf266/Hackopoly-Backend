const express = require("express");
const User = require("../models/User");
const verifyToken = require("../middleware/verifyToken");

const router = express.Router();

router.get("/", verifyToken, async (req, res) => {
  try {
  
    const currentUserId =
      req.user._id || req.user.userId || req.user.id;
    const players = await User.find({})

      .select("_id username xp rank stats.wins avatarColor avatarToken")
      .sort({ xp: -1, "stats.wins": -1 })
      .limit(100)

    const leaderboard = players.map((player, index) => ({
      position: index + 1,
      userId: player._id,
      username: player.username,
      xp: player.xp,
      rank: player.rank,
      wins: player.stats?.wins || 0,
      avatarColor: player.avatarColor,
      avatarToken: player.avatarToken,
      isYou: String(player._id) === String(currentUserId)
    }));

    res.status(200).json({
      leaderboard
    });
  } catch (error) {
    console.error("Leaderboard error:", error);

    res.status(500).json({
      message: "Unable to load leaderboard"
    });
  }
});

module.exports = router;
