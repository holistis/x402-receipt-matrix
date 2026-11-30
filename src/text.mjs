// Small text helpers shared by the pure modules.
// Zero-width and bidi control characters (U+200B to U+200F, U+202A to U+202E, U+2060, U+FEFF) can cut a name in two, hide a link
// or flip the order of what a reader sees. The ranges are built from code points so that this source stays readable.
const RANGES = [[0x200b, 0x200f], [0x202a, 0x202e], [0x2060, 0x2060], [0xfeff, 0xfeff]]
const INVISIBLE = new RegExp('[' + RANGES.map(([a, b]) => String.fromCodePoint(a) + '-' + String.fromCodePoint(b)).join('') + ']', 'g')

export const withoutInvisible = (s) => String(s ?? '').replace(INVISIBLE, '')
