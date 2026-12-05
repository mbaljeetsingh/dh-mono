/**
 * The App Store listing (EAS Metadata), with what cannot live in store.config.json added
 * at push time: the version (from app.json) and the review contact's phone (from the
 * environment). Apple requires the phone and the repo is public, so pushing looks like:
 *
 *   DH_REVIEW_PHONE="+91 …" pnpm dlx eas-cli metadata:push
 *
 * There is no demo account: the app has no sign-in (`demoRequired: false`).
 */
const config = require("./store.config.json");
const app = require("./app.json");

// The App Store version the listing is pushed to is always the app's own: Apple refuses
// the version step without one, and a hand-copied number drifts from app.json.
config.apple.version = app.expo.version;

const phone = process.env.DH_REVIEW_PHONE;
if (!phone) {
  throw new Error("Set DH_REVIEW_PHONE (the App Review contact number) before pushing metadata.");
}
config.apple.review.phone = phone;

module.exports = config;
