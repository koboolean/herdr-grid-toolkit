# Third-party notices

Herdr Grid Toolkit's own code is under the [MIT License](LICENSE).

- **herdr-git** is an optional, separate project you install yourself. The Toolkit edits the installed layout and does not distribute the original Mod or its resources. The commit compared locally is `140b9bb08c7ba0751ae582632322373ae1842364`. Its `Copyright (c) 2026 ukkiee` notice and the [full MIT text](licenses/herdr-git-MIT.txt) are kept. [Original license](https://github.com/ukkiee/herdr-git/blob/140b9bb08c7ba0751ae582632322373ae1842364/LICENSE)
- **Herdr App** 0.1.18's tabs Mod was the reference for the Files and Changes buttons in the Grid toolbar. The parts modified from that button behaviour are under the [Apache License 2.0](licenses/herdr-app-Apache-2.0.txt). The Herdr executable and its bundled icons are referenced from your installation. [Original tabs Mod](https://github.com/herdrdev/herdr-app/blob/v0.1.18/defaults/mods/tabs/main.js) · [Original license](https://github.com/herdrdev/herdr-app/blob/v0.1.18/LICENSE)
- **AI Usage Bar** (removed in D22) was the Toolkit's MIT code; it is no longer distributed. The installer keeps only what takes an earlier install out again.
- **Translations** (`shared/i18n`) are the Toolkit's own MIT code and text, with no external i18n library.

## Review of the earlier Usage Bar

On December 3, 2026 the original repository's root files and license metadata were checked, and no explicit permission to redistribute was found. The Toolkit's first public `main` commit `24953972427ac5bcdd0f57be5443626b40b1dadb` has the Usage Bar slot and install support, but no implementation files or assets of that Mod. No original files that would need history changes were found on the branches checked. [Earlier Usage Bar](https://github.com/berkeatac/herdr-usage-bar) · [Toolkit's first public commit](https://github.com/koboolean/herdr-grid-toolkit/tree/24953972427ac5bcdd0f57be5443626b40b1dadb)

Earlier versions used the same Mod ID `usage-bar` so existing layouts kept their link, and kept the files they replaced in the backups in your settings folder. Since D22 the installer writes those files back from your own backup when it takes the Toolkit's Usage Bar out; the earlier Mod is never part of this repository, and its access to accounts and its license are not the Toolkit's to change.
