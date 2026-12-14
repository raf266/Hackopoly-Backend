const express = require("express");
const User = require("../models/User");
const verifyToken = require("../middleware/verifyToken");
const router = express.Router();
router.get("/me", verifyToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const user = await User.findById(userId).select(
      "username xp rank"
    );
    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }
    res.status(200).json({
      username: user.username,
      xp: user.xp,
      rank: user.rank,
   
    });
  } catch (error) {
    res.status(500).json({
      message: "Unable to load dashboard summary"
    });
  }
});
module.exports = router;