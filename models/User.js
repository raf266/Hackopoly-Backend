const mongoose = require("mongoose");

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
    rank:{
          type: String,
      default: "Beginner"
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
       isAdmin: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true },
);

userSchema.set("toJSON", {
  transform: (document, returnedObject) => {
    delete returnedObject.hashedPassword;
  },
});

const User = mongoose.model("User", userSchema);

module.exports = User;
