/**
 * The brand mark: ਹ across an open book. A copy of packages/tokens/brand/logo-badge.svg
 * (Metro has no SVG import here); change that file first, then this one.
 */
import { SvgXml } from "react-native-svg";

const XML =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">\n  <rect width="64" height="64" rx="14" fill="#113979"/>\n  <path d="M6 16.5Q19 12 32 17.5Q45 12 58 16.5V51.5Q45 47 32 52.5Q19 47 6 51.5Z" fill="#ffffff"/>\n  <path d="M32 17.5V52.5" stroke="#d6deea" stroke-width="1"/>\n  <g transform="translate(19.074 47.986) scale(0.04600 -0.04600)">\n    <clipPath id="ha-line"><rect x="-100" y="499" width="800" height="200"/></clipPath>\n    <clipPath id="ha-body"><rect x="-100" y="-100" width="800" height="599"/></clipPath>\n    <path fill="#d28423" clip-path="url(#ha-line)" d="M-20 593H582V499H499V166Q499 74 442.5 31.5Q386 -11 291 -11Q239 -11 192.0 6.5Q145 24 109.5 55.5Q74 87 53.0 129.0Q32 171 32 221Q32 259 44.0 287.5Q56 316 77.0 334.5Q98 353 126.5 362.0Q155 371 188 371H282V276H215Q181 276 166.0 260.0Q151 244 151 218Q151 189 163.5 164.5Q176 140 196.5 122.0Q217 104 242.0 94.0Q267 84 293 84Q336 84 357.5 103.5Q379 123 379 170V499H-20Z"/>\n    <path fill="#113979" clip-path="url(#ha-body)" d="M-20 593H582V499H499V166Q499 74 442.5 31.5Q386 -11 291 -11Q239 -11 192.0 6.5Q145 24 109.5 55.5Q74 87 53.0 129.0Q32 171 32 221Q32 259 44.0 287.5Q56 316 77.0 334.5Q98 353 126.5 362.0Q155 371 188 371H282V276H215Q181 276 166.0 260.0Q151 244 151 218Q151 189 163.5 164.5Q176 140 196.5 122.0Q217 104 242.0 94.0Q267 84 293 84Q336 84 357.5 103.5Q379 123 379 170V499H-20Z"/>\n  </g>\n</svg>\n';

export function BrandMark({ size = 28 }: { size?: number }) {
  return <SvgXml xml={XML} width={size} height={size} accessibilityLabel="Hukamnama" />;
}
