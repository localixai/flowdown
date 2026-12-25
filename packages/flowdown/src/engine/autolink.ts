/**
 * Addresses in angle brackets, by the patterns in the CommonMark specification. Apart from the
 * inline pass, so that what reads the source before it (`core/dollars`) takes these alone.
 */

// The specification's own character classes name control characters.
// oxlint-disable-next-line no-control-regex
export const reAutolink = /<([A-Za-z][A-Za-z0-9.+-]{1,31}:[^<>\x00-\x20]*)>/y
export const reEmailAutolink =
  /<([a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)>/y
