const GameRoom = require("../models/GameRoom");
const { QUARANTINE_SQUARE } = require("../constants/gameRules");
const { gameChannel } = require("./helpers");

// What happens on the squares that are not territories (see BOARD_LAYOUT in gameRules.js).
// Start pays its bonus in turn:roll; Quarantine on its own is "just visiting".

// Security Alert squares draw one of these at random, like a Chance card
const SECURITY_EVENTS = require("../constants/events");

// Only change the room if it is still this player's turn after their roll
function turnGuard(room, playerIndex) {
    return {
        _id: room._id,
        status: "active",
        currentTurn: room.currentTurn,
        round: room.round,
        turnRolled: true,
        [`players.${playerIndex}.user`]: room.players[playerIndex].user,
    };
}

// Draw a random Security Alert card for the player on an Alert square and apply it
// in one atomic update, then tell everyone which card it was
async function triggerSecurityEvent(io, room, playerIndex, pick = Math.random) {
    const player = room.players[playerIndex];
    const card = SECURITY_EVENTS[Math.floor(pick() * SECURITY_EVENTS.length)];

    const inc = {};
    const set = {};
    let coins = 0; // the player's change in coins

    // never take more coins than the player has
    if (card.coins) {
        coins = card.coins < 0 ? -Math.min(player.coins, -card.coins) : card.coins;
    }

    // a fine paid to each other player, shared out evenly if the player is short
    if (card.payEach) {
        const others = room.players.map((_, i) => i).filter((i) => i !== playerIndex);
        const each = Math.min(card.payEach, Math.floor(player.coins / others.length));
        if (each > 0) {
            others.forEach((i) => { inc[`players.${i}.coins`] = each; });
            coins = -each * others.length;
        }
    }

    if (coins) inc[`players.${playerIndex}.coins`] = coins;
    if (card.skip) set[`players.${playerIndex}.skipNextTurn`] = true;
    if (card.bonusTime) inc[`players.${playerIndex}.bonusTime`] = card.bonusTime;

    const guard = turnGuard(room, playerIndex);
    if (coins < 0) guard[`players.${playerIndex}.coins`] = { $gte: -coins };

    const update = {
        $push: { eventLog: { eventCode: card.code, player: player.user, round: room.round } },
    };
    if (Object.keys(inc).length) update.$inc = inc;
    if (Object.keys(set).length) update.$set = set;

    const updated = await GameRoom.findOneAndUpdate(guard, update, {
        returnDocument: "after",
    });
    if (!updated) return null;

    io.to(gameChannel(room.code)).emit("event:triggered", {
        userId: player.user,
        card: {
            code: card.code,
            title: card.title,
            text: card.text,
            good: card.good,
            coins, // what it really did to the player's coins
            bonusTime: card.bonusTime || 0,
            skip: Boolean(card.skip),
        },
    });
    return updated;
}

// Breach!: straight to Quarantine (no Start bonus) and miss the next turn
async function sendToQuarantine(io, room, playerIndex) {
    const player = room.players[playerIndex];

    const updated = await GameRoom.findOneAndUpdate(
        turnGuard(room, playerIndex),
        {
            $set: {
                [`players.${playerIndex}.position`]: QUARANTINE_SQUARE,
                [`players.${playerIndex}.skipNextTurn`]: true,
            },
            $push: { eventLog: { eventCode: "breach", player: player.user, round: room.round } },
        },
        { returnDocument: "after" }
    );
    if (!updated) return null;

    io.to(gameChannel(room.code)).emit("player:quarantined", {
        userId: player.user,
        position: QUARANTINE_SQUARE,
    });
    return updated;
}

module.exports = { SECURITY_EVENTS, triggerSecurityEvent, sendToQuarantine };
