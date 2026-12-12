
const User = require("../models/User");
const jwt = require("jsonwebtoken");
const AuditLog = require("../models/AuditLog");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const SystemSetting = require("../models/SystemSetting");
const Department = require("../models/Department");
const Course = require("../models/Course");
const { sendInstitutionalEmail } = require("../services/email.service");
const { isEmailVerificationRequired } = require("../config/authPolicy");
const { getPrimaryClientUrl } = require("../config/cors");

const digestToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

// ============================================
// FIXLOOP AUTHENTICATION CONTROLLER
// ============================================

// JWT CONFIGURATION
const JWT_ISSUER = "fixloop-api";
const JWT_AUDIENCE = "fixloop-client";
const JWT_ALGORITHM = "HS256";
const DEFAULT_TOKEN_EXPIRY = "1d";

const VERIFICATION_TOKEN_TTL_MS = 30 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
const EMAIL_CHANGE_TTL_MS = 30 * 60 * 1000;

// ============================================
// HELPER: GENERATE JWT TOKEN
// ============================================

const generateAuthToken = (user) => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  return jwt.sign(
    {
      roles: user.roles,
      tokenVersion: user.tokenVersion ?? 0,
    },
    secret,
    {
      subject: user._id.toString(),
      expiresIn: process.env.JWT_EXPIRES_IN || DEFAULT_TOKEN_EXPIRY,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithm: JWT_ALGORITHM,
    }
  );
};

// ============================================
// HELPER: RECORD AUDIT ACTIVITY
// ============================================

const recordAuditActivity = async ({
  user,
  action,
  resource,
  description,
  req,
  statusCode = 200,
}) => {
  try {
    await AuditLog.create({
      actor: {
        userId: user._id,
        name:
          [user.firstName, user.lastName].filter(Boolean).join(" ") ||
          user.name ||
          user.email ||
          "Unknown User",
        email: user.email || "",
        roles: Array.isArray(user.roles) ? user.roles : [],
      },
      action,
      resource,
      resourceId: user._id.toString(),
      description,
      request: {
        method: req.method,
        path: (req.originalUrl || req.url || "").split("?")[0],
        ip: req.ip || "",
        userAgent: req.get("user-agent") || "",
      },
      statusCode,
    });
  } catch (error) {
    console.error("[AUDIT] Failed to record activity:", error.message);
  }
};

// ============================================
// HELPER: VALIDATE PASSWORD
// ============================================

const isValidPassword = (password, minimumLength = 8) => {
  return (
    typeof password === "string" &&
    password.length >= minimumLength &&
    /[A-Za-z]/.test(password) &&
    /\d/.test(password) &&
    Buffer.byteLength(password, "utf8") <= 72
  );
};

const getMinimumPasswordLength = async () => {
  const settings = await SystemSetting.findOne({ key: "main" }).select("security.minimumPasswordLength").lean();
  return settings?.security?.minimumPasswordLength || 8;
};

// ============================================
// HELPER: VALIDATE EMAIL
// ============================================

const normalizeEmail = (email) => {
  if (typeof email !== "string") {
    return null;
  }

  const normalized = email.trim().toLowerCase();

  if (
    normalized.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
  ) {
    return null;
  }

  return normalized;
};

// ============================================
// POST /api/auth/register
// REGISTER NEW STUDENT
// ============================================

const registerUser = async (req, res, next) => {
  try {
    const { firstName, lastName, email, password, confirmPassword, phone, institutionalId, department, course, admissionYear } = req.body || {};

    if (
      typeof firstName !== "string" ||
      typeof lastName !== "string" ||
      !firstName.trim() ||
      !lastName.trim() ||
      !email ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "First name, last name, email and password are required",
      });
    }

    const cleanFirstName = firstName.trim();
    const cleanLastName = lastName.trim();
    const normalizedEmail = normalizeEmail(email);

    if (
      cleanFirstName.length < 2 ||
      cleanFirstName.length > 50 ||
      cleanLastName.length < 1 ||
      cleanLastName.length > 50
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid first and last names",
      });
    }

    if (!normalizedEmail) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address",
      });
    }

    if (!isValidPassword(password, await getMinimumPasswordLength())) {
      return res.status(400).json({
        success: false,
        message:
          "Password must contain at least 8 characters and no more than 72 UTF-8 bytes",
      });
    }

    if (confirmPassword !== password) return res.status(400).json({ success: false, message: "Password confirmation does not match" });
    if (phone !== undefined && (typeof phone !== "string" || phone.trim().length > 20)) return res.status(400).json({ success: false, message: "Phone number must be 20 characters or fewer" });
    if (institutionalId !== undefined && (typeof institutionalId !== "string" || institutionalId.trim().length > 80)) return res.status(400).json({ success: false, message: "Student ID must be 80 characters or fewer" });

    const settings = await SystemSetting.findOne({ key: "main" }).lean();
    if (settings?.registration?.allowStudentRegistration === false) return res.status(403).json({ success: false, message: "Student registration is currently closed" });
    if (institutionalId?.trim() && await User.exists({ institutionalId: institutionalId.trim() })) return res.status(409).json({ success: false, message: "Student ID is already registered" });
    let departmentId = null;
    let courseId = null;
    if (department) {
      if (!/^[a-f\d]{24}$/i.test(String(department))) return res.status(400).json({ success: false, message: "Invalid department" });
      const activeDepartment = await Department.findOne({ _id: department, status: "active" }).select("_id").lean();
      if (!activeDepartment) return res.status(400).json({ success: false, message: "Select an active department" });
      departmentId = activeDepartment._id;
    }
    if (course) {
      if (!/^[a-f\d]{24}$/i.test(String(course))) return res.status(400).json({ success: false, message: "Invalid course" });
      const activeCourse = await Course.findOne({ _id: course, status: "active", ...(departmentId ? { department: departmentId } : {}) }).select("_id department").lean();
      if (!activeCourse) return res.status(400).json({ success: false, message: "Select an active course in the chosen department" });
      if (!departmentId) departmentId = activeCourse.department;
      courseId = activeCourse._id;
    }
    if (admissionYear !== undefined && (!Number.isInteger(admissionYear) || admissionYear < 1900 || admissionYear > new Date().getFullYear() + 1)) return res.status(400).json({ success: false, message: "Provide a valid admission year" });

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    const clientUrl = getPrimaryClientUrl();
    const requireVerification = isEmailVerificationRequired(settings?.registration?.requireEmailVerification);

    if (requireVerification && !clientUrl) {
      return res.status(503).json({
        success: false,
        message: "Email verification is not configured",
      });
    }

    const verificationToken = crypto.randomBytes(32).toString("base64url");
    const verificationTokenHash = digestToken(verificationToken);

    const user = await User.create({
      firstName: cleanFirstName,
      lastName: cleanLastName,
      email: normalizedEmail,
      phone: typeof phone === "string" ? phone.trim() : undefined,
      institutionalId: institutionalId?.trim() || undefined,
      department: departmentId,
      requestedCourse: courseId,
      admissionYear: admissionYear || null,
      password,
      passwordChangedAt: new Date(),
      roles: ["student"],
      accountStatus: settings?.registration?.requireStudentApproval ? "pending" : "active",
      emailVerified: !requireVerification,
      ...(requireVerification ? { emailVerificationTokenHash: verificationTokenHash, emailVerificationExpiresAt: new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS) } : {}),
    });

    await recordAuditActivity({ user, action: "STUDENT_REGISTERED", resource: "user", description: "Student self-registration created", req, statusCode: 201 });

    try {
      if (requireVerification) {
      await sendInstitutionalEmail({
        to: user.email,
        subject: "Verify your FixLoop email address",
        title: "Verify your email address",
        message:
          "Use this single-use link within 30 minutes to verify your email address.",
        actionUrl: `${clientUrl.replace(/\/$/, "")}/verify-email?token=${encodeURIComponent(
          verificationToken
        )}`,
        actionLabel: "Verify email",
      });
      }
    } catch (error) {
      await User.updateOne(
        {
          _id: user._id,
          emailVerificationTokenHash: verificationTokenHash,
        },
        {
          $unset: {
            emailVerificationTokenHash: 1,
          },
          $set: {
            emailVerificationExpiresAt: null,
          },
        }
      );

      console.error(
        "[EMAIL] Registration verification delivery failed:",
        error.message
      );

      return res.status(503).json({
        success: false,
        message: "Verification email could not be sent",
      });
    }

    return res.status(201).json({
      success: true,
        message: requireVerification
          ? "Student account registered. Check your email to verify your account."
          : settings?.registration?.requireStudentApproval
            ? "Student registration submitted. Your account is awaiting institutional approval."
            : "Student account registered. You can sign in now.",
      data: {
        user: user.toJSON(),
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: "Registration validation failed",
        errors: Object.values(error.errors).map((item) => item.message),
      });
    }

    return next(error);
  }
};

const getRegistrationOptions = async (req, res, next) => {
  try {
    const [settings, departments, courses] = await Promise.all([
      SystemSetting.findOne({ key: "main" }).select("registration.allowStudentRegistration registration.requireEmailVerification").lean(),
      Department.find({ status: "active" }).select("name code").sort({ name: 1 }).lean(),
      Course.find({ status: "active" }).select("name code department").sort({ name: 1 }).lean(),
    ]);
    return res.json({ success: true, data: { enabled: settings?.registration?.allowStudentRegistration !== false, requireEmailVerification: isEmailVerificationRequired(settings?.registration?.requireEmailVerification), departments, courses } });
  } catch (error) { return next(error); }
};

// ============================================
// POST /api/auth/login
// AUTHENTICATE USER AND GENERATE JWT
// ============================================

const loginUser = async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "Authentication service is not configured",
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    if (user.lockUntil && user.lockUntil > new Date()) return res.status(423).json({ success: false, message: "Too many failed sign-in attempts. Try again later." });
    const isPasswordValid = await user.comparePassword(password);

    if (!isPasswordValid) {
      const settings = await SystemSetting.findOne({ key: "main" }).select("security.maxLoginAttempts").lean();
      const maximum = settings?.security?.maxLoginAttempts || 5;
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      if (user.failedLoginAttempts >= maximum) user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
      await user.save();
      AuditLog.create({ actor: { userId: user._id, name: `${user.firstName} ${user.lastName}`, email: user.email, roles: user.roles }, action: "LOGIN_FAILED", resource: "auth", resourceId: String(user._id), description: "Sign-in failed", request: { method: req.method, path: req.originalUrl.split("?")[0], ip: req.ip || "", userAgent: req.get("user-agent") || "" }, statusCode: 401 }).catch(() => {});
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    if (user.accountStatus !== "active") {
      return res.status(403).json({
        success: false,
        message: "Your account is not currently active",
      });
    }

    const registrationSettings = await SystemSetting.findOne({ key: "main" }).select("registration.requireEmailVerification").lean();
    const requireVerification = isEmailVerificationRequired(registrationSettings?.registration?.requireEmailVerification);
    if (requireVerification && !user.emailVerified) {
      return res.status(403).json({
        success: false,
        message: "Verify your email address before signing in",
      });
    }

    if (user.mustChangePassword) return res.status(403).json({ success: false, code: "PASSWORD_RESET_REQUIRED", message: "Complete the password reset from the email link before signing in." });

    const token = generateAuthToken(user);

    user.lastLoginAt = new Date();
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    recordAuditActivity({
      user,
      action: "LOGIN",
      resource: "auth",
      description: "User logged in successfully",
      req,
      statusCode: 200,
    }).catch((error) => {
      console.error("[AUDIT] Login logging error:", error.message);
    });

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        token,
        tokenType: "Bearer",
        expiresIn: process.env.JWT_EXPIRES_IN || DEFAULT_TOKEN_EXPIRY,
        user: user.toJSON(),
        mustChangePassword: user.mustChangePassword,
      },
    });
  } catch (error) {
    console.error("Login controller error:", error);
    return next(error);
  }
};

// ============================================
// GET /api/auth/me
// GET CURRENT AUTHENTICATED USER
// ============================================

const getCurrentUser = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Authenticated user retrieved successfully",
      data: {
        user: req.user.toJSON(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// PATCH /api/auth/me
// UPDATE USER PROFILE
// ============================================

const updateProfile = async (req, res, next) => {
  try {
    const allowedFields = ["firstName", "lastName", "phone"];
    const receivedFields = Object.keys(req.body || {});

    if (receivedFields.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one field to update",
      });
    }

    const invalidFields = receivedFields.filter(
      (field) => !allowedFields.includes(field)
    );

    if (invalidFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "You cannot update these fields",
        fields: invalidFields,
      });
    }

    for (const field of receivedFields) {
      const value = req.body[field];

      if (typeof value !== "string") {
        return res.status(400).json({
          success: false,
          message: `${field} must be a string`,
        });
      }

      const cleanedValue = value.trim();

      if (
        field === "firstName" &&
        (cleanedValue.length < 2 || cleanedValue.length > 50)
      ) {
        return res.status(400).json({
          success: false,
          message: "First name must contain 2–50 characters",
        });
      }

      if (
        field === "lastName" &&
        (cleanedValue.length < 1 || cleanedValue.length > 50)
      ) {
        return res.status(400).json({
          success: false,
          message: "Last name must contain 1–50 characters",
        });
      }

      if (field === "phone" && cleanedValue.length > 20) {
        return res.status(400).json({
          success: false,
          message: "Phone number cannot exceed 20 characters",
        });
      }

      req.user[field] = cleanedValue;
    }

    await req.user.save();

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: {
        user: req.user.toJSON(),
      },
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: "Profile validation failed",
      });
    }

    return next(error);
  }
};

// ============================================
// POST /api/auth/logout
// INVALIDATE ALL EXISTING JWT SESSIONS
// ============================================

const logoutUser = async (req, res, next) => {
  try {
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      {
        $inc: {
          tokenVersion: 1,
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!updatedUser) {
      return res.status(401).json({
        success: false,
        message: "User account not found",
      });
    }

    await recordAuditActivity({ user: req.user, action: "SESSION_REVOKED", resource: "auth", description: "User logged out and all sessions were revoked", req });

    return res.status(200).json({
      success: true,
      message: "Logout successful. All existing sessions invalidated.",
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// POST /api/auth/accept-invitation
// ACCEPT INSTITUTIONAL INVITATION
// ============================================

const acceptInvitation = async (req, res, next) => {
  try {
    const { token, password, confirmPassword } = req.body || {};

    if (
      typeof token !== "string" ||
      token.length < 32 ||
      !isValidPassword(password, await getMinimumPasswordLength())
      || confirmPassword !== password
    ) {
      return res.status(400).json({
        success: false,
        message:
          "A valid invitation and password of at least 8 characters are required",
      });
    }

    const tokenHash = digestToken(token);

    const user = await User.findOne({
      invitationTokenHash: tokenHash,
      invitationExpiresAt: { $gt: new Date() },
      accountStatus: "pending",
    }).select("+invitationTokenHash");

    if (!user) {
      const expired = await User.findOne({
        invitationTokenHash: tokenHash,
        invitationExpiresAt: { $lte: new Date() },
        accountStatus: "pending",
      }).select("email firstName");

      if (expired) {
        sendInstitutionalEmail({
          to: expired.email,
          subject: "Your FixLoop invitation has expired",
          title: "Your invitation link has expired",
          message:
            "The invitation link is no longer valid. Contact your institutional administrator to request a new invitation.",
        }).catch((error) => {
          console.error(
            "[EMAIL] Invitation expiry notice delivery failed:",
            error.message
          );
        });
      }

      return res.status(400).json({
        success: false,
        message: "Invitation is invalid, expired, or already used",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const consumed = await User.findOneAndUpdate(
      {
        _id: user._id,
        invitationTokenHash: tokenHash,
        invitationExpiresAt: { $gt: new Date() },
        accountStatus: "pending",
      },
      {
        $set: {
          password: passwordHash,
          accountStatus: "active",
          emailVerified: true,
          passwordChangedAt: new Date(),
          invitationExpiresAt: null,
        },
        $unset: {
          invitationTokenHash: 1,
        },
        $inc: {
          tokenVersion: 1,
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!consumed) {
      return res.status(400).json({
        success: false,
        message: "Invitation is invalid, expired, or already used",
      });
    }

    await AuditLog.create({
      actor: {
        userId: consumed._id,
        name: `${consumed.firstName} ${consumed.lastName}`,
        email: consumed.email,
        roles: consumed.roles,
      },
      action: "INVITATION_ACCEPTED",
      resource: "user",
      resourceId: String(consumed._id),
      description:
        "Institutional invitation accepted and account activated",
      request: {
        method: req.method,
        path: req.originalUrl.split("?")[0],
        ip: req.ip || "",
        userAgent: req.get("user-agent") || "",
      },
      statusCode: 200,
    });

    sendInstitutionalEmail({
      to: consumed.email,
      subject: "Your FixLoop account is active",
      title: "Welcome to FixLoop",
      message:
        "Your institutional account is active. You can now sign in with your institutional email and password.",
    }).catch((error) => {
      console.error("[EMAIL] Activation notice delivery failed:", error.message);
    });

    return res.json({
      success: true,
      message:
        "Invitation accepted. Your account is active; you may now sign in.",
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// POST /api/auth/verify-email
// VERIFY STUDENT EMAIL
// ============================================

const verifyEmail = async (req, res, next) => {
  try {
    const { token } = req.body || {};

    if (
      typeof token !== "string" ||
      token.length !== 43 ||
      !/^[A-Za-z0-9_-]+$/.test(token)
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid verification token is required",
      });
    }

    const approvalRequired = (await SystemSetting.findOne({ key: "main" }).select("registration.requireStudentApproval").lean())?.registration?.requireStudentApproval === true;
    const verified = await User.findOneAndUpdate(
      {
        emailVerificationTokenHash: digestToken(token),
        emailVerificationExpiresAt: { $gt: new Date() },
        emailVerified: false,
        roles: "student",
      },
      {
        $set: {
          emailVerified: true,
          emailVerificationExpiresAt: null,
          ...(approvalRequired ? { accountStatus: "pending" } : {}),
        },
        $unset: {
          emailVerificationTokenHash: 1,
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!verified) {
      return res.status(400).json({
        success: false,
        message: "Verification token is invalid, expired, or already used",
      });
    }

    await recordAuditActivity({ user: verified, action: "EMAIL_VERIFIED", resource: "user", description: "Student email address verified", req });

    return res.json({
      success: true,
      message: approvalRequired ? "Email verified. Your account is awaiting institutional approval." : "Email address verified. You may now sign in.",
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// POST /api/auth/forgot-password
// REQUEST PASSWORD RESET
// ============================================

const requestPasswordReset = async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);

    if (email) {
      const user = await User.findOne({
        email,
        accountStatus: "active",
        emailVerified: true,
      });

      if (user) {
        const token = crypto.randomBytes(32).toString("base64url");

        user.passwordResetTokenHash = digestToken(token);
        user.passwordResetExpiresAt = new Date(
          Date.now() + PASSWORD_RESET_TTL_MS
        );

        await user.save();

        AuditLog.create({ actor: { userId: null, name: "Unauthenticated password reset request", email: "", roles: [] }, action: "PASSWORD_RESET_REQUESTED", resource: "auth", resourceId: String(user._id), description: "Password reset link requested", request: { method: req.method, path: req.originalUrl.split("?")[0], ip: req.ip || "", userAgent: req.get("user-agent") || "" }, statusCode: 202 }).catch(() => {});

        const base = getPrimaryClientUrl();

        if (base) {
          try {
            await sendInstitutionalEmail({
              to: user.email,
              subject: "FixLoop password reset",
              title: "Reset your password",
              message:
                "This secure link expires in 30 minutes and can be used once.",
              actionUrl: `${base.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(
                token
              )}`,
              actionLabel: "Reset password",
            });
          } catch (error) {
            user.passwordResetTokenHash = undefined;
            user.passwordResetExpiresAt = null;
            await user.save();

            console.error(
              "[EMAIL] Password reset delivery failed:",
              error.message
            );
          }
        } else {
          user.passwordResetTokenHash = undefined;
          user.passwordResetExpiresAt = null;
          await user.save();
        }
      }
    }

    return res.json({
      success: true,
      message:
        "If an eligible account exists, a password reset email has been sent.",
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================
// POST /api/auth/reset-password
// RESET PASSWORD
// ============================================

const resetPassword = async (req, res, next) => {
  try {
    const { token, password, confirmPassword } = req.body || {};

    if (
      typeof token !== "string" ||
      !isValidPassword(password, await getMinimumPasswordLength()) || confirmPassword !== password
    ) {
      return res.status(400).json({
        success: false,
        message:
          "A valid reset token and password of at least 8 characters are required",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.findOneAndUpdate(
      {
        passwordResetTokenHash: digestToken(token),
        passwordResetExpiresAt: { $gt: new Date() },
        accountStatus: "active",
        emailVerified: true,
      },
      {
        $set: {
          password: passwordHash,
          passwordChangedAt: new Date(),
          mustChangePassword: false,
          passwordResetExpiresAt: null,
        },
        $unset: {
          passwordResetTokenHash: 1,
        },
        $inc: {
          tokenVersion: 1,
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Reset link is invalid, expired, or already used",
      });
    }

    await recordAuditActivity({ user, action: "PASSWORD_RESET", resource: "user", description: "Password reset completed", req });

    return res.json({
      success: true,
      message: "Password reset completed. Sign in with your new password.",
    });
  } catch (error) {
    return next(error);
  }
};

const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    if (typeof currentPassword !== "string" || !isValidPassword(newPassword, await getMinimumPasswordLength()) || newPassword !== confirmPassword) return res.status(400).json({ success: false, message: "Enter your current password and matching new password that meets the configured password policy" });
    const user = await User.findById(req.user._id).select("+password");
    if (!user || !(await user.comparePassword(currentPassword))) return res.status(401).json({ success: false, message: "Current password is incorrect" });
    if (await user.comparePassword(newPassword)) return res.status(400).json({ success: false, message: "Choose a password different from your current password" });
    user.password = newPassword;
    user.passwordChangedAt = new Date();
    user.mustChangePassword = false;
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = null;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    await recordAuditActivity({ user, action: "PASSWORD_CHANGED", resource: "user", description: "User changed their password", req });
    return res.json({ success: true, message: "Password changed. Sign in again with the new password." });
  } catch (error) { return next(error); }
};

const resendVerificationEmail = async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!email) return res.status(400).json({ success: false, message: "Provide a valid email address" });
    const user = await User.findOne({ email, roles: "student", emailVerified: false, accountStatus: { $in: ["active", "pending"] } });
    if (user) {
      const base = getPrimaryClientUrl();
      if (!base) return res.status(503).json({ success: false, message: "Email verification is not configured" });
      const token = crypto.randomBytes(32).toString("base64url");
      user.emailVerificationTokenHash = digestToken(token);
      user.emailVerificationExpiresAt = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);
      await user.save();
      try { await sendInstitutionalEmail({ to: user.email, subject: "Verify your FixLoop email address", title: "Verify your email address", message: "Use this single-use link within 30 minutes to verify your email address.", actionUrl: `${base.replace(/\/$/, "")}/verify-email?token=${encodeURIComponent(token)}`, actionLabel: "Verify email" }); }
      catch (error) { user.emailVerificationTokenHash = undefined; user.emailVerificationExpiresAt = null; await user.save(); return res.status(503).json({ success: false, message: "Verification email could not be sent. Try again later." }); }
    }
    return res.json({ success: true, message: "If the account needs verification, a new link has been sent." });
  } catch (error) { return next(error); }
};

// ============================================
// POST /api/auth/email-change/request
// REQUEST SUPER ADMIN EMAIL CHANGE
// ============================================

const requestEmailChange = async (req, res, next) => {
  try {
    // Only the canonical Admin role can request an email change.
    // The authentication middleware must also verify the
    // current account is active and its tokenVersion is valid.

    if (
      !req.user ||
      req.user.accountStatus !== "active" ||
      !Array.isArray(req.user.roles) ||
      !req.user.roles.includes("admin")
    ) {
      return res.status(403).json({
        success: false,
        message: "Only an active Super Admin can change the account email",
      });
    }

    const email = normalizeEmail(req.body?.email);

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address",
      });
    }

    if (email === req.user.email.toLowerCase()) {
      return res.status(400).json({
        success: false,
        message: "New email must differ from the current email",
      });
    }

    const existingUser = await User.exists({
      email,
      _id: { $ne: req.user._id },
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    const clientUrl = getPrimaryClientUrl();

    if (!clientUrl) {
      return res.status(503).json({
        success: false,
        message: "Email verification is not configured",
      });
    }

    const token = crypto.randomBytes(32).toString("base64url");
    const tokenHash = digestToken(token);

    const expiresAt = new Date(
      Date.now() + EMAIL_CHANGE_TTL_MS
    );

    // Store only the SHA-256 token hash.
    // Existing email remains unchanged until verification.

    const updated = await User.updateOne(
      {
        _id: req.user._id,
        accountStatus: "active",
        roles: "admin",
      },
      {
        $set: {
          emailChangeTarget: email,
          emailChangeTokenHash: tokenHash,
          emailChangeExpiresAt: expiresAt,
        },
      }
    );

    if (!updated.matchedCount) {
      return res.status(403).json({
        success: false,
        message: "Active Super Admin account could not be verified",
      });
    }

    try {
      await sendInstitutionalEmail({
        to: email,
        subject: "Verify your FixLoop email change",
        title: "Verify your new email address",
        message:
          "Use this single-use link within 30 minutes to change the email address on your FixLoop account.",
        actionUrl: `${clientUrl.replace(
          /\/$/,
          ""
        )}/email-change/verify?token=${encodeURIComponent(token)}`,
        actionLabel: "Verify email change",
      });
    } catch (error) {
      await User.updateOne(
        {
          _id: req.user._id,
          emailChangeTokenHash: tokenHash,
        },
        {
          $unset: {
            emailChangeTarget: 1,
            emailChangeTokenHash: 1,
          },
          $set: {
            emailChangeExpiresAt: null,
          },
        }
      );

      console.error(
        "[EMAIL] Email change verification delivery failed:",
        error.message
      );

      return res.status(503).json({
        success: false,
        message: "Verification email could not be sent",
      });
    }

    return res.status(202).json({
      success: true,
      message: "Verification link sent to the new email address",
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    return next(error);
  }
};

// ============================================
// POST /api/auth/email-change/confirm
// CONFIRM SUPER ADMIN EMAIL CHANGE
// ============================================

const confirmEmailChange = async (req, res, next) => {
  try {
    const { token } = req.body || {};

    if (
      typeof token !== "string" ||
      token.length !== 43 ||
      !/^[A-Za-z0-9_-]+$/.test(token)
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid verification token is required",
      });
    }

    const tokenHash = digestToken(token);

    // The filter ensures:
    // 1. The token exists and is unexpired.
    // 2. The token belongs to an active Admin.
    // 3. A pending new email exists.
    //
    // The aggregation update preserves the same user document,
    // password, roles, permissions and audit history.

    const changed = await User.findOneAndUpdate(
      {
        emailChangeTokenHash: tokenHash,
        emailChangeExpiresAt: { $gt: new Date() },
        emailChangeTarget: { $type: "string" },
        roles: "admin",
        accountStatus: "active",
      },
      [
        {
          $set: {
            email: "$emailChangeTarget",
            emailVerified: true,
            emailChangeExpiresAt: null,
            emailChangeTarget: "$$REMOVE",
            emailChangeTokenHash: "$$REMOVE",
            tokenVersion: {
              $add: [
                { $ifNull: ["$tokenVersion", 0] },
                1,
              ],
            },
          },
        },
      ],
      {
        returnDocument: "after",
        updatePipeline: true,
      }
    );

    if (!changed) {
      return res.status(400).json({
        success: false,
        message: "Verification token is invalid, expired, or already used",
      });
    }

    // Record the completed email change.
    await AuditLog.create({
      actor: {
        userId: changed._id,
        name: `${changed.firstName} ${changed.lastName}`,
        email: changed.email,
        roles: changed.roles,
      },
      action: "EMAIL_CHANGED",
      resource: "user",
      resourceId: String(changed._id),
      description:
        "Super Admin account email changed after new address verification",
      request: {
        method: req.method,
        path: (req.originalUrl || req.url || "").split("?")[0],
        ip: req.ip || "",
        userAgent: req.get("user-agent") || "",
      },
      statusCode: 200,
    });

    return res.status(200).json({
      success: true,
      message:
        "Email address verified and updated. Please sign in again.",
      data: {
        email: changed.email,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    return next(error);
  }
};

// ============================================
// EXPORT CONTROLLERS
// ============================================

module.exports = {
  registerUser,
  loginUser,
  getCurrentUser,
  updateProfile,
  logoutUser,
  acceptInvitation,
  verifyEmail,
  requestPasswordReset,
  resetPassword,
  requestEmailChange,
  confirmEmailChange,
  changePassword,
  resendVerificationEmail,
  getRegistrationOptions,
};
