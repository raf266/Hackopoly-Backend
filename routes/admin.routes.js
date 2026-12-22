const router = require("express").Router();

const verifyToken = require("../middleware/verifyToken");
const isAdmin = require("../middleware/isAdmin");
const { hashFlag } = require("../utils/flags");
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
router.post("/challenges", verifyToken, isAdmin, async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      difficulty,
      mode,
      flag,
      dynamicFlag = false,
      hints = [],
      files = []
    } = req.body;
    if (!title || !description || !category || !difficulty || !mode) {
      return res.status(400).json({
        message:
          "Title, description, category, difficulty, and mode are required"
      });
    }
    if (!dynamicFlag && !flag) {
      return res.status(400).json({
        message: "A flag is required for a non-dynamic challenge"
      });
    }
    // the same bcrypt hash the seeds use, so the game's verifyFlag accepts the answer
    const flagHash = dynamicFlag ? undefined : await hashFlag(flag);
    const challenge = await Challenge.create({
      title: title.trim(),
      description: description.trim(),
      category,
      difficulty: Number(difficulty),
      mode,
      dynamicFlag,
      flagHash,
      hints,
      files
    });
    res.status(201).json({
      message: "Challenge created successfully",
      challenge: {
        _id: challenge._id,
        title: challenge.title,
        description: challenge.description,
        category: challenge.category,
        difficulty: challenge.difficulty,
        mode: challenge.mode,
        dynamicFlag: challenge.dynamicFlag,
        hints: challenge.hints,
        files: challenge.files
      }
    });
  } catch (error) {
    console.error(error);
    if (error.message === "Flag is too long" || error.message === "Invalid flag") {
      return res.status(400).json({ message: error.message });
    }
    if (error.name === "ValidationError") {
      return res.status(400).json({
        message: "Invalid challenge data"
      });
    }
    res.status(500).json({
      message: "Could not create challenge"
    });
  }
});
module.exports = router;
