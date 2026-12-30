const express = require("express");
const { closePool } = require("./config/db");
const routes = require("./routes");

const app = express();
const port = Number(process.env.PORT || 3000);

app.use(express.json());
app.use("/", routes);

const server = app.listen(port, () => {
  console.log(`Server running at http://localhost:${server.address().port}`);
});

function shutdown() {
  server.close(() => closePool());
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
