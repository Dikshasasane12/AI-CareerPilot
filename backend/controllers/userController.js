const { body } = require("express-validator");
const User = require("../models/User");

const experienceLevels = ["Student", "Fresher", "Mid-level", "Experienced", "Career changer"];

const updateProfileRules = [
  body("fullName").optional().trim().isLength({ min: 2, max: 100 }).withMessage("Full name must contain 2 to 100 characters."),
  body("email").optional().trim().isEmail().normalizeEmail().withMessage("Enter a valid email address."),
  body("phoneNumber").optional({ values: "falsy" }).trim().isLength({ max: 30 }).withMessage("Phone number cannot exceed 30 characters."),
  body("skills").optional().isArray().withMessage("Skills must be an array of strings."),
  body("skills.*").optional().trim().isLength({ min: 1, max: 60 }).withMessage("Each skill must contain 1 to 60 characters."),
  body("experienceLevel").optional().isIn(experienceLevels).withMessage("Choose a valid experience level."),
  body("education").optional({ values: "falsy" }).trim().isLength({ max: 200 }).withMessage("Education cannot exceed 200 characters."),
  body("careerInterests").optional().isArray().withMessage("Career interests must be an array of strings."),
  body("careerInterests.*").optional().trim().isLength({ min: 1, max: 60 }).withMessage("Each career interest must contain 1 to 60 characters."),
];

const changePasswordRules = [
  body("currentPassword").isString().isLength({ min: 1 }).withMessage("Current password is required."),
  body("newPassword")
    .isLength({ min: 8, max: 128 })
    .withMessage("New password must contain 8 to 128 characters.")
    .matches(/[A-Za-z]/)
    .withMessage("New password must contain at least one letter.")
    .matches(/\d/)
    .withMessage("New password must contain at least one number."),
];

async function updateProfile(req, res, next) {
  try {
    const allowedFields = [
      "fullName",
      "email",
      "phoneNumber",
      "skills",
      "experienceLevel",
      "education",
      "careerInterests",
    ];

    const updates = {};
    allowedFields.forEach((field) => {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) updates[field] = req.body[field];
    });

    if (!Object.keys(updates).length) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one profile field to update.",
        errors: [],
      });
    }

    if (updates.email) {
      const duplicate = await User.findOne({
        email: updates.email.toLowerCase(),
        _id: { $ne: req.user._id },
      });
      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: "An account with this email already exists.",
          errors: [{ field: "email", message: "Email is already registered." }],
        });
      }
      updates.email = updates.email.toLowerCase();
    }

    if (Array.isArray(updates.skills)) {
      updates.skills = [...new Set(updates.skills.map((skill) => skill.trim()).filter(Boolean))];
    }
    if (Array.isArray(updates.careerInterests)) {
      updates.careerInterests = [
        ...new Set(updates.careerInterests.map((interest) => interest.trim()).filter(Boolean)),
      ];
    }

    Object.assign(req.user, updates);
    await req.user.save();

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      data: { user: req.user.toJSON() },
    });
  } catch (error) {
    return next(error);
  }
}

async function changePassword(req, res, next) {
  try {
    const user = await User.findById(req.user._id).select("+password");
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
        errors: [],
      });
    }

    const currentPasswordMatches = await user.comparePassword(req.body.currentPassword);
    if (!currentPasswordMatches) {
      return res.status(400).json({
        success: false,
        message: "Current password is incorrect.",
        errors: [{ field: "currentPassword", message: "Enter the correct current password." }],
      });
    }

    if (req.body.currentPassword === req.body.newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password must be different from the current password.",
        errors: [{ field: "newPassword", message: "Choose a different password." }],
      });
    }

    user.password = req.body.newPassword;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password changed successfully.",
      data: { instruction: "Sign in again if your client requires token refresh." },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  changePassword,
  changePasswordRules,
  updateProfile,
  updateProfileRules,
};
