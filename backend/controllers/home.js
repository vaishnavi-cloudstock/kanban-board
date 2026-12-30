function home(req, res) {
  res.json({ message: "Backend is running" });
}

module.exports = { home };
