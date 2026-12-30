const { authenticate } = require("../middleware/auth");
const router = require("express").Router();
const { rateLimit } = require("express-rate-limit");
const auth = require("../controllers/auth");

const limit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 });
const sessionLimit = rateLimit({ windowMs: 60 * 1000, limit: 120 });
router.get("/me", sessionLimit, authenticate, auth.me);
router.use(limit);
function requireMail(req, res, next) {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    return res.status(503).json({ message: "Email service is not configured" });
  }
  next();
}

router.post("/register", requireMail, auth.register);
router.post("/login", requireMail, auth.login);
router.post("/resend-otp", requireMail, auth.resend);
router.post("/verify-otp", auth.verify);

router.post("/logout", auth.logout);

router.use((error, req, res, next) => {
  console.error("Authentication error", error.code || error.name);
  res.status(500).json({ message: "Authentication unavailable" });
});

module.exports = router;

