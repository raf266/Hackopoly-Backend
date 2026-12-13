
const mongoose = require("mongoose");

const territorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    value: {
      type: Number,
      required: true,
      min: 0,
    },
    boardIndex: {
      type: Number,
      required: true,
      unique: true,
      min: 0,
    },
  },
  { timestamps: true }
);

const Territory = mongoose.model("Territory", territorySchema);

module.exports = Territory;
