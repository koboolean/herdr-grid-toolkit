// Where Node.js is. The installer rewrites this file in the installed copy with the absolute path
// it found (install.mjs `stableNode`): Herdr opened from the Dock or Finder does not get the PATH a
// shell profile builds (nvm, fnm, volta, asdf), so a bare "node" is often not found there.
export const NODE = "node";
