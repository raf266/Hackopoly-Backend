const mongoose = require("mongoose");
const { rankFor } = require("../utils/ranks");

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase:true
    },
      hashedPassword: {
      type: String,
      required: true
    },
    xp:{
    type: Number,
        default: 0,
      min: 0

    },
        stats: {
      wins: {
        type: Number,
        default: 0,
        min: 0
      },
      games: {
        type: Number,
        default: 0,
        min: 0
      },
      solves: {
        type: Number,
        default: 0,
        min: 0
      }},
    // how the avatar circle looks: a colour, and a game token or '' for initials
    avatarColor: {
      type: String,
      default: "#c4f04d"
    },
    avatarToken: {
      type: String,
      default: ""
    },
       isAdmin: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true },
);

// The rank always follows the XP, so it is worked out instead of saved.
// Queries that read rank must select xp.
userSchema.virtual("rank").get(function () {
  return rankFor(this.xp);
});

userSchema.set("toJSON", {
  transform: (document, returnedObject) => {
    delete returnedObject.hashedPassword;
  },
});

const User = mongoose.model("User", userSchema);

module.exports = User;
