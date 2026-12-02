/**
 * Metro for the monorepo: Expo's default config, which since SDK 52 detects
 * the pnpm workspace and watches its root on its own, plus NativeWind.
 *
 * @dh/core and @dh/tokens export their TypeScript source (no build step), and
 * Metro transpiles them like any app file because they sit inside that root.
 */
const { getDefaultConfig } = require("expo/metro-config");
const { withNativewind } = require("nativewind/metro");

module.exports = withNativewind(getDefaultConfig(__dirname));
