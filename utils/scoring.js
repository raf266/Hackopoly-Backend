
const Territory = require("../models/Territory");

const {
  MIN_DEFENSE_LEVEL,
  DEFENSE_VALUE_PER_LEVEL,
} = require("../constants/gameRules");

// Calculate one player's final score
async function calculatePlayerScore(room, player) {
  const ownedTerritories = room.territories.filter(
    (territoryState) =>
      territoryState.owner &&
      String(territoryState.owner) === String(player.user)
  );

  const territoryIds = ownedTerritories.map(
    (territoryState) => territoryState.territoryId
  );

  const territoryDetails = await Territory.find({
    _id: { $in: territoryIds },
  }).lean();

  const territoryValue = territoryDetails.reduce(
    (total, territory) => total + territory.value,
    0
  );

  // Defense level 1 is the default and gives no upgrade bonus.
  const upgradeValue = ownedTerritories.reduce(
    (total, territoryState) => {
      const extraLevels = Math.max(
        0,
        territoryState.defenseLevel - MIN_DEFENSE_LEVEL
      );

      return total + extraLevels * DEFENSE_VALUE_PER_LEVEL;
    },
    0
  );

  const finalScore =
    player.coins + territoryValue + upgradeValue;

  return {
    user: player.user,
    coins: player.coins,
    territoryValue,
    upgradeValue,
    finalScore,
  };
}

// Calculate scores for every player
async function calculateScores(room) {
  return Promise.all(
    room.players.map((player) =>
      calculatePlayerScore(room, player)
    )
  );
}

// Determine the winner using the agreed tie-break rules
function determineWinners(scores) {
  if (!scores.length) {
    return {
      winners: [],
      suddenDeathRequired: false,
    };
  }

  const highestScore = Math.max(
    ...scores.map((score) => score.finalScore)
  );

  let contenders = scores.filter(
    (score) => score.finalScore === highestScore
  );

  if (contenders.length === 1) {
    return {
      winners: contenders.map((player) => player.user),
      suddenDeathRequired: false,
    };
  }

  const highestCoins = Math.max(
    ...contenders.map((player) => player.coins)
  );

  contenders = contenders.filter(
    (player) => player.coins === highestCoins
  );

  if (contenders.length === 1) {
    return {
      winners: contenders.map((player) => player.user),
      suddenDeathRequired: false,
    };
  }

  return {
    winners: [],
    suddenDeathRequired: true,
    contenders: contenders.map((player) => player.user),
  };
}

module.exports = {
  calculatePlayerScore,
  calculateScores,
  determineWinners,
};
