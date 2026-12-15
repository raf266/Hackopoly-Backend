const GameRoom = require("../models/GameRoom");
const { TOKENS, tokenOf, freeToken } = GameRoom;
const { gameChannel, emitGameState, isPlayerIn, switchGameChannel } = require("./helpers");

const MAX_PLAYERS = 6;

function registerRoomHandlers(io, socket) {
    socket.on("room:join", async ({ code } = {}, callback) => {
        if (!code) return callback?.({ ok: false, error: "Room code required" });
        try {
            const room = await GameRoom.findOne({ code: String(code).toUpperCase() });
            if (!room) return callback?.({ ok: false, error: "Room not found" });

            if (!isPlayerIn(room, socket.user._id)) {
                if (room.status !== "waiting")
                    return callback?.({ ok: false, error: "This game has already started" });
                if (room.players.length >= MAX_PLAYERS)
                    return callback?.({ ok: false, error: "This room is full" });

                
                const updated = await GameRoom.findOneAndUpdate(
                    {
                        _id: room._id,
                        status: "waiting",
                        "players.user": { $ne: socket.user._id },
                        players: { $size: room.players.length },  
                    },
                    { $push: { players: { user: socket.user._id, turnOrder: room.players.length, token: freeToken(room.players) } } },
                    { returnDocument: "after", runValidators: true }
                );
                if (!updated)
                    return callback?.({ ok: false, error: "Room changed, please try again" });
            }

            switchGameChannel(socket, room.code); // leaves any previous game's channel
            socket.to(gameChannel(room.code)).emit("player:online", {
                userId: socket.user._id,
                username: socket.user.username,
            });
            await emitGameState(io, room.code);
            callback?.({ ok: true, code: room.code });
        } catch (err) {
            console.log(err);
            callback?.({ ok: false, error: "Could not join room" });
        }
    });

    // pick the token you stand as on the board, while the room is waiting
    socket.on("room:token", async ({ code, token } = {}, callback) => {
        if (!code) return callback?.({ ok: false, error: "Room code required" });
        if (!TOKENS.includes(token)) return callback?.({ ok: false, error: "Unknown token" });
        try {
            const room = await GameRoom.findOne({ code: String(code).toUpperCase() });
            if (!room) return callback?.({ ok: false, error: "Room not found" });
            if (!isPlayerIn(room, socket.user._id))
                return callback?.({ ok: false, error: "You are not in this room" });
            if (room.status !== "waiting")
                return callback?.({ ok: false, error: "Tokens can't change after the game has started" });

            const me = room.players.find((p) => String(p.user) === String(socket.user._id));
            if (me.token === token) return callback?.({ ok: true });

            const takenBy = room.players.find(
                (p) => String(p.user) !== String(socket.user._id) && tokenOf(p) === token
            );
            if (takenBy) return callback?.({ ok: false, error: "Someone already has that token" });

            // only if nobody grabbed it in the meantime
            const updated = await GameRoom.findOneAndUpdate(
                { _id: room._id, status: "waiting", "players.token": { $ne: token } },
                { $set: { "players.$[me].token": token } },
                { arrayFilters: [{ "me.user": socket.user._id }], returnDocument: "after" }
            );
            if (!updated) return callback?.({ ok: false, error: "Someone already has that token" });

            await emitGameState(io, room.code);
            callback?.({ ok: true });
        } catch (err) {
            console.log(err);
            callback?.({ ok: false, error: "Could not change token" });
        }
    });

    socket.on("room:leave", async ({ code } = {}, callback) => {
        if (!code) return callback?.({ ok: false, error: "Room code required" });
        try {
            const room = await GameRoom.findOne({ code: String(code).toUpperCase() });
            if (!room) return callback?.({ ok: false, error: "Room not found" });
            if (!isPlayerIn(room, socket.user._id))
                return callback?.({ ok: false, error: "You are not in this room" });
            if (room.status !== "waiting")
                return callback?.({ ok: false, error: "You can't leave a game in progress" });

            const remaining = room.players
                .filter((p) => String(p.user) !== String(socket.user._id))
                .sort((a, b) => a.turnOrder - b.turnOrder);

            const unchanged = {
                _id: room._id,
                status: "waiting",
                players: { $size: room.players.length },
            };

            if (remaining.length === 0) {
                const result = await GameRoom.deleteOne(unchanged);
                if (result.deletedCount === 0)
                    return callback?.({ ok: false, error: "Room changed, please try again" });
            } else {
                const updated = await GameRoom.findOneAndUpdate(
                    unchanged,
                    {
                        $set: {
                            players: remaining.map((p, i) => ({ ...p.toObject(), turnOrder: i })),
                            host: room.host.equals(socket.user._id) ? remaining[0].user : room.host,
                        },
                    },
                    { returnDocument: "after" }
                );
                if (!updated)
                    return callback?.({ ok: false, error: "Room changed, please try again" });
            }

            socket.leave(gameChannel(room.code));
            if (socket.data.code === room.code) socket.data.code = null;
            socket.to(gameChannel(room.code)).emit("player:offline", {
                userId: socket.user._id,
            });
            if (remaining.length > 0) await emitGameState(io, room.code);
            callback?.({ ok: true });
        } catch (err) {
            console.log(err);
            callback?.({ ok: false, error: "Could not leave room" });
        }
    });
    
}

module.exports = registerRoomHandlers;
