// Small text helpers shared by the pure modules.
// Characters a reader cannot see but a machine can: format and control characters (zero-width, bidi, tag characters, soft hyphen) and a few
// invisible fillers. They can cut a name in two, hide a link, flip the order of what a reader sees or carry hidden text. Tab, newline and
// carriage return are kept.
const INVISIBLE = new RegExp('[\\p{Cf}\\p{Cc}' + [0x034f, 0x115f, 0x1160, 0x3164, 0xffa0].map((c) => String.fromCodePoint(c)).join('') + ']', 'gu')

export const withoutInvisible = (s) => String(s ?? '').replace(INVISIBLE, (c) => (c === '\t' || c === '\n' || c === '\r' ? c : ''))
