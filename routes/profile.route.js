const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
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
      "username xp rank stats achievements avatarColor avatarToken"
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
      avatarColor: user.avatarColor,
      avatarToken: user.avatarToken,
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

// the choices for the avatar circle (the same lists live in the frontend's avatarOptions.js)
const AVATAR_COLORS = ["#c4f04d", "#ff1a1a", "#28925b", "#ffd21f", "#4aa8ff", "#ff7ac6", "#ff8a1f", "#fffdf3"];
const AVATAR_TOKENS = ["", "lock", "horse", "worm", "hook", "usb", "router", "key", "bot"];

// a fresh sign-in token, so a new username shows up straight away
function signToken(user) {
  const payload = { username: user.username, _id: user._id, isAdmin: user.isAdmin };
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "1h" });
}

// edit your own profile: username, avatar colour, avatar token
router.put("/", verifyToken, async (req, res) => {
  try {
    const { username, avatarColor, avatarToken } = req.body;
    const update = {};

    if (username !== undefined) {
      const name = String(username).toLowerCase().trim();
      if (name.length < 3 || name.length > 20) {
        return res.status(400).json({ message: "Username must be 3 to 20 characters" });
      }
      update.username = name;
    }

    if (avatarColor !== undefined) {
      if (!AVATAR_COLORS.includes(avatarColor)) {
        return res.status(400).json({ message: "Pick one of the avatar colours" });
      }
      update.avatarColor = avatarColor;
    }

    if (avatarToken !== undefined) {
      if (!AVATAR_TOKENS.includes(avatarToken)) {
        return res.status(400).json({ message: "Pick one of the avatar tokens" });
      }
      update.avatarToken = avatarToken;
    }

    const user = await User.findByIdAndUpdate(req.user._id, update, {
      returnDocument: "after",
      runValidators: true
    });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.status(200).json({
      accessToken: signToken(user),
      user: {
        _id: user._id,
        username: user.username,
        isAdmin: user.isAdmin,
        avatarColor: user.avatarColor,
        avatarToken: user.avatarToken
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Username already exists" });
    }
    console.error("Edit profile error:", error);
    res.status(500).json({ message: "Unable to update profile" });
  }
});

// change your own password: the current one has to match first
router.put("/password", verifyToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: "Current and new password are required" });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const correct = await bcrypt.compare(String(currentPassword), user.hashedPassword);
    if (!correct) {
      return res.status(401).json({ message: "Current password is wrong" });
    }

    user.hashedPassword = await bcrypt.hash(String(newPassword), 12);
    await user.save();

    res.status(200).json({ message: "Password changed" });
  } catch (error) {
    console.error("Change password error:", error);
    res.status(500).json({ message: "Unable to change password" });
  }
});

module.exports = router;
