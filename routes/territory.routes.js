const express = require("express");
const router = express.Router();

const territoryService = require("../services/territoryService");

// GET all territories
router.get("/", async (req, res) => {
  try {
    const territories = await territoryService.getAllTerritories();

    res.status(200).json(territories);
  } catch (error) {
    console.error("Error fetching territories:", error);
    res.status(500).json({ message: "Failed to fetch territories" });
  }
});

module.exports = router;