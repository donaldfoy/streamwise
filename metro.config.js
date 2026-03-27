const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const projectRoot = __dirname;

const config = getDefaultConfig(projectRoot);

const ignoredPaths = [
  path.resolve(projectRoot, ".local"),
  path.resolve(projectRoot, ".git"),
  path.resolve(projectRoot, "scripts"),
];

const originalBlockList = Array.isArray(config.resolver.blockList)
  ? config.resolver.blockList
  : config.resolver.blockList
  ? [config.resolver.blockList]
  : [];

config.resolver.blockList = [
  ...originalBlockList,
  new RegExp(`^${escapeRegex(path.resolve(projectRoot, ".local"))}.*`),
];

function escapeRegex(str) {
  return str.replace(/[/\-\\^$*+?.()|[\]{}]/g, "\\$&");
}

module.exports = config;
