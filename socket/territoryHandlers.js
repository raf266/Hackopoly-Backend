// Member 4 owns this file. Member 2's turnHandlers calls handleLanding after every roll.

// Called right after a player's dice move is saved.
// `room` is the updated GameRoom (new position already set), `playerIndex` is the index in room.players.
async function handleLanding(io, room, playerIndex) {
    // TODO (Member 4): free territory      → set room.pendingChallenge + send the challenge to the player
    //                  owned by someone else → charge the toll
    //                  own territory        → nothing
}

function registerTerritoryHandlers(io, socket) {
    // TODO (Member 4): challenge:submit, upgrades, etc.
}

module.exports = registerTerritoryHandlers;
module.exports.handleLanding = handleLanding;
