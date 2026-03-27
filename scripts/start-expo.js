process.on("uncaughtException", (err) => {
  if (err && (err.code === "ENOENT" || err.code === "EPERM" || err.code === "ENOTDIR")) {
    return;
  }
  console.error("Uncaught exception:", err);
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  if (reason && reason.code === "ENOENT") {
    return;
  }
  console.error("Unhandled rejection:", reason);
});

require("./node_modules/.bin/expo");
