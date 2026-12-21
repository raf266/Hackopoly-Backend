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

// Send a challenge privately to the player it was assigned to.
// A hack (Pay or Hack) also says kind "hack", whose territory it is and its defense level.
function emitChallenge(io, userId, { challenge, territoryIndex, expiresAt, kind = "capture", owner = null, defenseLevel = null }) {
  io.to(userChannel(userId)).emit("challenge:open", {
    challenge: {
      _id: challenge._id,
      title: challenge.title,
      description: challenge.description,
      category: challenge.category,
      difficulty: challenge.difficulty,
      hints: challenge.hints,
      files: challenge.files,
    },
    territoryIndex,
    expiresAt,
    kind,
    owner,
    defenseLevel,
  });
}

// ids of the users connected to a game, each listed once even with two tabs open
function onlineUserIds(io, code) {
  const socketIds = io.sockets.adapter.rooms.get(gameChannel(code)) || [];
  const userIds = [...socketIds].map((id) => String(io.sockets.sockets.get(id)?.user._id));
  return [...new Set(userIds)];
}

// tell a game that a user left, unless they still have another tab in it
function emitOffline(io, code, userId) {
  if (onlineUserIds(io, code).includes(String(userId))) return;
  io.to(gameChannel(code)).emit("player:offline", { userId });
}

function isPlayerIn(room, userId) {
  return room.players.some((p) => String(p.user._id || p.user) === String(userId));
}

// move a socket into a game's channel, leaving any other game channel it was in
async function switchGameChannel(io, socket, code) {
  const old = socket.data.code;
  if (old && old !== code) {
    socket.leave(gameChannel(old));
    emitOffline(io, old, socket.user._id);
  }
  socket.join(gameChannel(code));
  socket.data.code = code;
  // somebody is here, so the room is no longer waiting to be deleted
  await GameRoom.updateOne({ code, emptySince: { $ne: null } }, { $set: { emptySince: null } });
}

module.exports = {
  gameChannel,
  userChannel,
  emitGameState,
  emitChallenge,
  onlineUserIds,
  emitOffline,
  isPlayerIn,
  switchGameChannel,
};
