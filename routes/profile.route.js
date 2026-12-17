const express = require("express");
const mongoose = require("mongoose");
const User = require("../models/User");
const verifyToken = require("../middleware/verifyToken");

const router = express.Router();

router.get("/:id", verifyToken, async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid user ID"
      });
    }

    const user = await User.findById(id).select(
      "username xp rank stats achievements"
    );

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    const wins = user.stats?.wins || 0;
    const games = user.stats?.games || 0;

    const winRate = games === 0
      ? 0
      : Math.round((wins / games) * 100);

    const rankLimits = {
      Beginner: 500,
      Novice: 1000,
      Intermediate: 2000,
      Advanced: 3000,
      Expert: 5000
    };

    const nextRankXp = rankLimits[user.rank] || 5000;
    const progressPercent = Math.min(
      Math.round((user.xp / nextRankXp) * 100),
      100
    );

    res.status(200).json({
      userId: user._id,
      username: user.username,
      rank: user.rank,
      xp: user.xp,
      nextRankXp,
      progressPercent,
      stats: {
        wins,
        games,
        solves: user.stats?.solves || 0,
        winRate
      },
      achievements: user.achievements || []
    });
  } catch (error) {
    console.error("Profile error:", error);

    res.status(500).json({
      message: "Unable to load profile"
    });
  }
});

module.exports = router;
