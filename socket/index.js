const jwt = require("jsonwebtoken");
const GameRoom = require("../models/GameRoom");
const {
  gameChannel,
  userChannel,
  emitGameState,
  onlineUserIds,
  emitOffline,
  isPlayerIn,
  switchGameChannel,
} = require("./helpers");
const { newTurnDeadline } = require("./turnFlow");
const { emitSuddenDeath } = require("./suddenDeath");

const registerRoomHandlers = require("./roomHandlers");
const registerTurnHandlers = require("./turnHandlers");
const registerTerritoryHandlers = require("./territoryHandlers"); // Member 4
const { resendChallenge } = registerTerritoryHandlers;
const registerDefenseHandlers = require("./defenseHandlers");
const registerSuddenDeathHandlers = require("./suddenDeathHandlers");
// const registerCardHandlers = require("./cardHandlers");           // Member 1
// const registerChatHandlers = require("./chatHandlers");           // Member 2

function registerSocketHandlers(io) {
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = decoded.payload || decoded;
      next();
    } catch {
      next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    console.log(`Socket connected: ${socket.user.username} (${socket.id})`);
    socket.join(userChannel(socket.user._id));

    socket.on("game:join", async ({ code } = {}, callback) => {
      if (!code) return callback?.({ ok: false, error: "Room code required" });
      try {
        const room = await GameRoom.findOne({ code: String(code).toUpperCase() });
        if (!room) return callback?.({ ok: false, error: "Room not found" });
        if (!isPlayerIn(room, socket.user._id))
          return callback?.({ ok: false, error: "You are not in this room" });

        // The turn ran out while nobody was connected: give it a fresh start
        const now = new Date();
        if (room.status === "active" && (!room.turnEndsAt || room.turnEndsAt <= now)) {
          await GameRoom.updateOne(
            { _id: room._id, status: "active", turnEndsAt: room.turnEndsAt },
            { $set: { turnEndsAt: newTurnDeadline() } }
          );
        }

        await switchGameChannel(io, socket, room.code); // leaves any previous game's channel
        socket.to(gameChannel(room.code)).emit("player:online", {
          userId: socket.user._id,
          username: socket.user.username,
        });
        await emitGameState(io, room.code);
        await resendChallenge(io, room, socket.user._id);
        // back during Sudden Death: show this player the challenge again
        if (room.status === "suddenDeath") await emitSuddenDeath(socket, room);
        callback?.({ ok: true, online: onlineUserIds(io, room.code) });
      } catch (err) {
        console.log(err);
        callback?.({ ok: false, error: "Could not join game" });
      }
    });

    socket.on("game:leave", () => {
      const code = socket.data.code;
      if (!code) return;
      socket.leave(gameChannel(code));
      emitOffline(io, code, socket.user._id);
      socket.data.code = null;
    });

    // each feature's own events
    registerRoomHandlers(io, socket);
    registerTurnHandlers(io, socket);
    registerTerritoryHandlers(io, socket);
    registerDefenseHandlers(io, socket);
    registerSuddenDeathHandlers(io, socket);
    // registerCardHandlers(io, socket);
    // registerChatHandlers(io, socket);

    socket.on("disconnect", (reason) => {
      if (socket.data.code) {
        emitOffline(io, socket.data.code, socket.user._id);
      }
      console.log(`Socket disconnected: ${socket.user.username} (${reason})`);
    });
  });
}

module.exports = registerSocketHandlers;
