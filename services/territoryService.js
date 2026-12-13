const Territory = require("../models/Territory");

// Get all territories in board order
async function getAllTerritories() {
  return await Territory.find().sort({ boardIndex: 1 });
}

module.exports = {
  getAllTerritories,
};