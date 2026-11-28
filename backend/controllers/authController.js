const { body } = require("express-validator");
const User = require("../models/User");
const generateToken = require("../utils/generateToken");

const registerRules = [
  body("fullName").trim().isLength({ min: 2, max: 100 }).withMessage("Full name must contain 2 to 100 characters."),
  body("email").trim().isEmail().normalizeEmail().withMessage("Enter a valid email address."),
  body("password")
    .isLength({ min: 8, max: 128 })
    .withMessage("Password must contain 8 to 128 characters.")
    .matches(/[A-Za-z]/)
    .withMessage("Password must contain at least one letter.")
    .matches(/\d/)
    .withMessage("Password must contain at least one number."),
];

const loginRules = [
  body("email").trim().isEmail().normalizeEmail().withMessage("Enter a valid email address."),
  body("password").isString().isLength({ min: 1 }).withMessage("Password is required."),
];

async function register(req, res, next) {
  try {
    const { fullName, email, password, phoneNumber, skills, experienceLevel, education, careerInterests } = req.body;
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
        errors: [{ field: "email", message: "Email is already registered." }],
      });
    }

    const user = await User.create({
      fullName,
      email,
      password,
      phoneNumber,
      skills,
      experienceLevel,
      education,
      careerInterests,
    });
    const token = generateToken(user._id);

    return res.status(201).json({
      success: true,
      message: "Account registered successfully.",
      data: { user: user.toJSON(), token },
    });
  } catch (error) {
    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const email = req.body.email.toLowerCase();
    const user = await User.findOne({ email }).select("+password");
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
        errors: [],
      });
    }

    const passwordMatches = await user.comparePassword(req.body.password);
    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
        errors: [],
      });
    }

    const token = generateToken(user._id);
    return res.status(200).json({
      success: true,
      message: "Login successful.",
      data: { user: user.toJSON(), token },
    });
  } catch (error) {
    return next(error);
  }
}

async function getMe(req, res) {
  return res.status(200).json({
    success: true,
    message: "User profile retrieved successfully.",
    data: { user: req.user.toJSON() },
  });
}

function logout(req, res) {
  return res.status(200).json({
    success: true,
    message: "Logout successful. Remove the token from client storage.",
    data: { instruction: "Delete the JWT from localStorage or secure cookies." },
  });
}

module.exports = { getMe, login, loginRules, logout, register, registerRules };