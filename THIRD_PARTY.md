# Third-party notices

The Toolkit's own code is under the [MIT License](LICENSE).

- **herdr-git** is a dependency you install separately. The Toolkit edits the installed layout and does not distribute the original Mod or its resources. The commit compared locally is `140b9bb08c7ba0751ae582632322373ae1842364`. Its `Copyright (c) 2026 ukkiee` notice and the [full MIT text](licenses/herdr-git-MIT.txt) are kept. [Original license](https://github.com/ukkiee/herdr-git/blob/140b9bb08c7ba0751ae582632322373ae1842364/LICENSE)
- **Herdr App** 0.1.18's tabs Mod was the reference for the Files and Changes buttons in the Grid toolbar. The parts modified from that button behaviour are under the [Apache License 2.0](licenses/herdr-app-Apache-2.0.txt). The Herdr executable and its bundled icons are referenced from your installation. [Original tabs Mod](https://github.com/herdrdev/herdr-app/blob/v0.1.18/defaults/mods/tabs/main.js) · [Original license](https://github.com/herdrdev/herdr-app/blob/v0.1.18/LICENSE)
- **AI Usage Bar** is the Toolkit's MIT code. It uses the Herdr Mod API, Claude Code's status line and auth commands, the Codex App Server JSON-RPC and the Gemini CLI version command. It uses no service icons, and none of the external Usage Bar's screens, collection code, tests or image assets. Its refresh icon is drawn for the Toolkit. [Herdr 0.1.18 Mod API](https://github.com/herdrdev/herdr-app/blob/v0.1.18/defaults/AGENTS.md)
- **Translations** (`shared/i18n`) are the Toolkit's own MIT code and text, with no external i18n library.

## Review of the earlier Usage Bar

On December 3, 2026 the original repository's root files and license metadata were checked, and no explicit permission to redistribute was found. The Toolkit's first public `main` commit `24953972427ac5bcdd0f57be5443626b40b1dadb` has the Usage Bar slot and install support, but no implementation files or assets of that Mod. No original files that would need history changes were found on the branches checked. [Earlier Usage Bar](https://github.com/berkeatac/herdr-usage-bar) · [Toolkit's first public commit](https://github.com/koboolean/herdr-koboolean-toolkit/tree/24953972427ac5bcdd0f57be5443626b40b1dadb)

Locally, the same Mod ID `usage-bar` is used so existing layouts keep their link. Files replaced on install are kept in the backups in your settings folder. Other local files of an earlier Mod stay according to install ownership, and the Toolkit's Usage Bar runs only `collect.mjs` from its new entry file.
