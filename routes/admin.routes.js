const router = require("express").Router();

const verifyToken = require("../middleware/verifyToken");
const isAdmin = require("../middleware/isAdmin");

const User = require("../models/User");
const GameRoom = require("../models/GameRoom");
const Challenge = require("../models/Challenge");
const Submission = require("../models/Submission");

router.get("/dashboard", verifyToken, isAdmin, async (req, res) => {
  try {
    const [
      totalUsers,
      activeGames,
      finishedGames,
      totalChallenges,
      totalSubmissions,
      correctSubmissions,
      recentUsers,
      activeRooms
    ] = await Promise.all([
      User.countDocuments(),

      GameRoom.countDocuments({ status: "active" }),

      GameRoom.countDocuments({ status: "finished" }),

      Challenge.countDocuments(),

      Submission.countDocuments(),

      Submission.countDocuments({ correct: true }),

      User.find()
        .select("username role isAdmin xp rank stats createdAt")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),

      GameRoom.find({ status: "active" })
        .select("code host players round status")
        .populate("host", "username")
        .populate("players.user", "username")
        .limit(5)
        .lean()
    ]);

    res.json({
      summary: {
        totalUsers,
        activeGames,
        finishedGames,
        totalChallenges,
        totalSubmissions,
        correctSubmissions,
        incorrectSubmissions: totalSubmissions - correctSubmissions
      },
      recentUsers,
      activeGames: activeRooms
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Could not load admin dashboard"
    });
  }
});

module.exports = router;
