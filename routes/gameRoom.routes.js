const router = require("express").Router();
const crypto = require("crypto");
const GameRoom = require("../models/GameRoom");
const verifyToken = require("../middleware/verifyToken");


router.get("/", async (req, res) => {
    try {
        // Lobby: only rooms that are still open to join
        const rooms = await GameRoom.find({ status: "waiting" });
        res.status(200).json(rooms);
    } catch (error) {
        console.log(error);
        res.status(500).json({ message: error.message });
    }
});

function generateRoomCode() {
    return crypto.randomBytes(3).toString("hex").toUpperCase();
}

router.post("/",verifyToken, async (req, res) => {
    try {
        const { maxRounds, description, name } = req.body;

        const roomData = {
            host: req.user._id,
            players: [{ user: req.user._id, turnOrder: 0, token: "lock" }],
            maxRounds: maxRounds !== undefined ? maxRounds : 10,
            description: description !== undefined ? description : "",
            name: name !== undefined ? name : "",
        };

        const newRoom = await GameRoom.create({ ...roomData, code: generateRoomCode() });
        res.status(201).json(newRoom);

    } catch (error) {
        console.log(error);
        if (error.name === "ValidationError") {
            return res.status(400).json({ message: error.message });
        }
        res.status(500).json({ message: "Internal Server Error" });
    }
});

router.get("/:code", async (req, res) => {
    try {
        const room = await GameRoom.findOne({ code: req.params.code.toUpperCase() });
        if (!room) {
            return res.status(404).json({ message: "Room not found" });
        }
        res.status(200).json(room);
    } catch (error) {
        console.log(error);
        res.status(500).json({ message: error.message });
    }
});

router.delete("/:code", verifyToken, async (req, res) => {
    try {
        const room = await GameRoom.findOne({ code: req.params.code.toUpperCase() });
        if (!room) {
            return res.status(404).json({ message: "Room not found" });
        }
        if (!room.host.equals(req.user._id)) {
            return res.status(403).json({ message: "Only the host can delete this room" });
        }
        await room.deleteOne();
        res.status(200).json({ message: "Room deleted successfully" });
    } catch (error) {
        console.log(error);
        res.status(500).json({ message: error.message });
    }
});

router.put("/:code", verifyToken, async (req, res) => {
    try {
        const room = await GameRoom.findOne({ code: req.params.code.toUpperCase() });
        if (!room) {
            return res.status(404).json({ message: "Room not found" });
        }
        if (!room.host.equals(req.user._id)) {
            return res.status(403).json({ message: "Only the host can update this room" });
        }
        if (room.status !== "waiting") {
            return res.status(400).json({ message: "Settings can't be changed after the game has started" });
        }

        // Only these fields can be changed by the client
        const { maxRounds } = req.body;
        if (maxRounds !== undefined) room.maxRounds = maxRounds;

        await room.save();
        res.status(200).json(room);
    } catch (error) {
        console.log(error);
        if (error.name === "ValidationError") {
            return res.status(400).json({ message: error.message });
        }
        res.status(500).json({ message: "Internal Server Error" });
    }
});
module.exports = router;
