// Ranks, lowest first, and the XP each one starts at
const RANKS = [
  { name: "Beginner", xp: 0 },
  { name: "Novice", xp: 500 },
  { name: "Intermediate", xp: 1000 },
  { name: "Advanced", xp: 2000 },
  { name: "Expert", xp: 3000 },
];

// The rank a player's XP has earned
function rankFor(xp = 0) {
  return RANKS.findLast((rank) => xp >= rank.xp)?.name ?? RANKS[0].name;
}

// The XP goal on the profile page: the next rank,
// or the top rank itself once it is reached (so progress stays at 100%)
function nextRankXp(xp = 0) {
  return (RANKS.find((rank) => rank.xp > xp) ?? RANKS.at(-1)).xp;
}

module.exports = { RANKS, rankFor, nextRankXp };
