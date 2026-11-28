const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, "Full name is required."],
      trim: true,
      minlength: [2, "Full name must contain at least 2 characters."],
      maxlength: [100, "Full name cannot exceed 100 characters."],
    },
    email: {
      type: String,
      required: [true, "Email is required."],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [254, "Email cannot exceed 254 characters."],
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email address."],
    },
    password: {
      type: String,
      required: [true, "Password is required."],
      minlength: [8, "Password must contain at least 8 characters."],
      select: false,
    },
    phoneNumber: { type: String, trim: true, maxlength: 30, default: "" },
    skills: { type: [String], default: [] },
    experienceLevel: {
      type: String,
      enum: ["Student", "Fresher", "Mid-level", "Experienced", "Career changer"],
      default: "Fresher",
    },
    education: { type: String, trim: true, maxlength: 200, default: "" },
    careerInterests: { type: [String], default: [] },
  },
  { timestamps: true },
);

userSchema.pre("save", async function hashPassword() {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.set("toJSON", {
  transform: (document, returned) => {
    delete returned.password;
    delete returned.__v;
    return returned;
  },
});

module.exports = mongoose.model("User", userSchema);