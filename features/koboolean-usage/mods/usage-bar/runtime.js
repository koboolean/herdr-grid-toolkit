// Per-machine facts. The installer rewrites this file in the installed copy (install.mjs `GENERATED`);
// what is here is only the default for a copy nobody installed.
// NODE: where Node.js is. Herdr opened from the Dock or Finder does not get the PATH a shell
// profile builds (nvm, fnm, volta, asdf), so a bare "node" is often not found there.
export const NODE = "node";
// INSTALLER: how to start the Toolkit installer from any folder, for commands the popup lets people copy.
export const INSTALLER = "./install.sh";
