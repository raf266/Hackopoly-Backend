const GameRoom = require("../models/GameRoom");

// Shared by index.js and every handler file.
// Handlers should import from here, not from ./index, to avoid a circular require.

function gameChannel(code) {
  return `game:${String(code).toUpperCase()}`;
}

function userChannel(userId) {
  return `user:${userId}`;
}

async function emitGameState(io, code) {
  const room = await GameRoom.findOne({ code: String(code).toUpperCase() })
    .populate("players.user", "username");
  if (room) io.to(gameChannel(room.code)).emit("game:state", room);
  return room;
}

function isPlayerIn(room, userId) {
  return room.players.some((p) => String(p.user._id || p.user) === String(userId));
}

// move a socket into a game's channel, leaving any other game channel it was in
function switchGameChannel(socket, code) {
  const old = socket.data.code;
  if (old && old !== code) {
    socket.leave(gameChannel(old));
    socket.to(gameChannel(old)).emit("player:offline", { userId: socket.user._id });
  }
  socket.join(gameChannel(code));
  socket.data.code = code;
}

module.exports = { gameChannel, userChannel, emitGameState, isPlayerIn, switchGameChannel };
