/**
 * The App Store listing (EAS Metadata; eas.json's `metadataPath` points here), with what
 * cannot live in store.config.json added at push time: the version and the review
 * contact's phone. Apple requires the phone and the repo is public, so pushing looks like:
 *
 *   DH_REVIEW_PHONE="+91 …" pnpm dlx eas-cli metadata:push
 *
 * Never run `metadata:pull`: eas-cli writes what it pulls into store.config.json,
 * phone included, and that file is committed. Edit the JSON and push instead.
 *
 * There is no demo account: the app has no sign-in (`demoRequired: false`).
 */
const config = require("./store.config.json");
const app = require("./app.json");

// The App Store version the listing goes to: the app's own, as Apple refuses the version
// step without one and a hand-copied number drifts. eas-cli edits the version of that
// number, and renames the editable one if none matches, so when App Store Connect is
// already on the next version before app.json is, name it: DH_STORE_VERSION=1.1.
config.apple.version = process.env.DH_STORE_VERSION || app.expo.version;

// Only a push sends the phone; `metadata:lint` loads this file too and needs no secret.
const pushing = process.argv.some((arg) => arg.includes("metadata:push"));
const phone = process.env.DH_REVIEW_PHONE;
if (pushing && !phone) {
  throw new Error("Set DH_REVIEW_PHONE (the App Review contact number) before pushing metadata.");
}
config.apple.review.phone = phone || "+910000000000";

module.exports = config;
