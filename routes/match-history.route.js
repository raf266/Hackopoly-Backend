/*const express = require("express");
const User = require("../models/User");
const GameRoom = require("../models/GameRoom");
const verifyToken = require("../middleware/verifyToken");

const router = express.Router();

router.get("/:id/matches", verifyToken, async (req, res) => {
  try {
    const playerId = req.params.id;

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
   
     .select("players winnerId endedAt roomCode")
     .sort({ endedAt: -1 })


    const history = matches.map((match) => {
      const player = match.players.find(
        (item) => String(item.userId) === String(playerId)
      );

      return {
        matchId: match._id,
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
      matches: history
    });
  } catch (error) {
    console.error("Match history error:", error);

    res.status(500).json({
      message: "Unable to load match history"
    });
  }
});

module.exports = router;*/
