const GameRoom = require("../models/GameRoom");
const { EMPTY_ROOM_MS, FINISHED_ROOM_MS } = require("../constants/gameRules");
const { gameChannel, onlineUserIds } = require("./helpers");
const { advanceTurn } = require("./turnFlow");

const TURN_CHECK_MS = 5 * 1000;
const CLEANUP_MS = 60 * 1000;

// Move on from turns that ran out of time, so a missing player can't freeze the game.
// With nobody connected the game just waits; cleanUpRooms deletes it later.
async function endExpiredTurns(io) {
    const now = new Date();
    const rooms = await GameRoom.find({
        status: "active",
        turnEndsAt: { $lte: now },
    });

    for (const room of rooms) {
        if (!onlineUserIds(io, room.code).length) continue;

        try {
            const player = room.players.find(
                (p) => p.turnOrder === room.currentTurn
            );
            const updated = await advanceTurn(io, room, {
                turnEndsAt: { $lte: now },
            });

            if (updated) {
                io.to(gameChannel(room.code)).emit("turn:timeout", {
                    userId: player?.user,
                });
            }
        } catch (err) {
            console.log(`Turn timeout failed for ${room.code}:`, err);
        }
    }
}

// Delete old finished games, and unfinished rooms that stayed empty too long.
async function cleanUpRooms(io) {
    const now = Date.now();

    await GameRoom.deleteMany({
        status: "finished",
        endedAt: { $lte: new Date(now - FINISHED_ROOM_MS) },
    });

    const rooms = await GameRoom.find({
        status: { $in: ["waiting", "active"] },
    }).select("code emptySince");

    const occupied = [];
    const newlyEmpty = [];
    const abandoned = [];

    for (const room of rooms) {
        if (onlineUserIds(io, room.code).length) {
            if (room.emptySince) occupied.push(room._id);
        } else if (!room.emptySince) {
            newlyEmpty.push(room._id);
        } else if (now - room.emptySince >= EMPTY_ROOM_MS) {
            abandoned.push(room._id);
        }
    }

    await GameRoom.updateMany(
        { _id: { $in: occupied } },
        { $set: { emptySince: null } }
    );
    await GameRoom.updateMany(
        { _id: { $in: newlyEmpty }, emptySince: null },
        { $set: { emptySince: new Date(now) } }
    );
    // emptySince is checked again in case someone came back just now
    await GameRoom.deleteMany({
        _id: { $in: abandoned },
        status: { $ne: "finished" },
        emptySince: { $lte: new Date(now - EMPTY_ROOM_MS) },
    });
}

// Run a job again and again, never twice at the same time.
function repeat(job, ms) {
    let running = false;

    setInterval(async () => {
        if (running) return;
        running = true;
        try {
            await job();
        } catch (err) {
            console.log("Game timer failed:", err);
        } finally {
            running = false;
        }
    }, ms).unref();
}

function startGameTimers(io) {
    repeat(() => endExpiredTurns(io), TURN_CHECK_MS);
    repeat(() => cleanUpRooms(io), CLEANUP_MS);
}

module.exports = { startGameTimers, endExpiredTurns, cleanUpRooms };
