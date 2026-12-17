# Project Zomboid Build Planner

Plan Build 42.23.0 characters, customize their appearance, and check your multiplayer roster's skill coverage. Share a character link or export presets for the game.

Open **Mods** on a character to enable any combination of supported mods. The planner includes Somewhat Traits and its optional Skills module. Mod choices follow the character in saved presets and share links.

[Open the planner](https://j4ckgl33s0n.github.io/pz-build-planner/) · [Transfer presets into the game](docs/transfer.md) · [Game data](docs/game-data.md)

Run locally with Python 3 and open [localhost:8000](http://localhost:8000/).

    python -m http.server 8000 --bind 127.0.0.1 --directory site

Run the tests with Node.js 24 or newer.

    node --test

[Zero-Clause BSD license for the planner code](LICENSE)
