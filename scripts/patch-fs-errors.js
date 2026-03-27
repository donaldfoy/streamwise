// Clear stale Metro port on startup — runs once in the parent process only.
// Child processes inherit METRO_PORT_CLEARED=1 so they skip this block.
if (!process.env.METRO_PORT_CLEARED) {
  process.env.METRO_PORT_CLEARED = "1";
  try {
    require("child_process").execSync(
      "fuser -k 8081/tcp 8082/tcp 2>/dev/null || true",
      { stdio: "ignore" }
    );
  } catch (_) {}
}

process.on("uncaughtException", function patchHandler(err) {
  if (err && (err.code === "ENOENT" || err.code === "EPERM" || err.code === "ENOTDIR" || err.code === "EACCES")) {
    return;
  }
  process.removeListener("uncaughtException", patchHandler);
  process.emit("uncaughtException", err);
});
