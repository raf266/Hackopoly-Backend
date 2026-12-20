
require("dotenv").config();

const mongoose = require("mongoose");
const connectToDB = require("../config/db");
const Territory = require("../models/Territory");

const territories = [
  { name: "Email Server", category: "Phishing Analysis", value: 200, boardIndex: 0 },
  { name: "Web Server", category: "Web Security", value: 250, boardIndex: 1 },
  { name: "Workstation", category: "Digital Forensics", value: 250, boardIndex: 2 },
  { name: "Database", category: "Cryptography", value: 300, boardIndex: 3 },
  { name: "Dark Market", category: "OSINT", value: 300, boardIndex: 4 },
  { name: "Firewall", category: "Networking", value: 350, boardIndex: 5 },
  { name: "Cloud Server", category: "Cloud Security", value: 400, boardIndex: 6 },
  { name: "Security Operations Center", category: "Log Analysis", value: 500, boardIndex: 7 },
  { name: "Data Center", category: "Mixed", value: 750, boardIndex: 8 },
  { name: "Headquarters", category: "Advanced CTF", value: 1000, boardIndex: 9 },
  // added after the first ten, so their numbers stay the same
  { name: "AI Core", category: "Prompt Injection", value: 850, boardIndex: 10 },
  { name: "Git Repository", category: "Secrets Exposure", value: 150, boardIndex: 11 },
];

async function seedTerritories() {
  try {
    await connectToDB();

    for (const territory of territories) {
      await Territory.updateOne(
        { boardIndex: territory.boardIndex },
        { $set: territory },
        { upsert: true }
      );
    }

    console.log("Territories seeded successfully!");
  } catch (error) {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
}

seedTerritories();
