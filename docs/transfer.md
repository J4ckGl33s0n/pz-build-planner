# Transfer presets into Project Zomboid

Open a character in the planner and choose **Export**. Set an in-game preset name, then download the build for occupation and traits, the appearance for the outfit, or both. Manually entered skill levels travel with planner presets and share links. Project Zomboid applies starting skill levels from the occupation and traits on character creation.

1. Close Project Zomboid and open the game's user data folder.

   | Operating system | Preset folder |
   | --- | --- |
   | Windows | `%UserProfile%\Zomboid\Lua` |
   | macOS and Linux | `~/Zomboid/Lua/` |
   | Custom `-cachedir` | The `Lua` folder inside that directory |

   The preset files are in the user data directory. [The Indie Stone support forum](https://theindiestone.com/forums/topic/80345-save-location-of-selected-occupation-and-traits-and-customised-character/) · [Custom cache directory](https://theindiestone.com/forums/topic/103945-project-zomboid-crashing-on-launch/?comment=500111&do=findComment)

2. If the matching file is absent, move the downloaded `saved_builds.txt` or `saved_outfits.txt` into the folder. If it already exists, back it up, then append the single line shown under **Preset entry** in the planner. Use a name that is unique in that file. Keep the existing `VERSION=1` first line in `saved_outfits.txt` and save as UTF-8.
3. Start a new character in 42.23.0. Choose the build preset from the dropdown on the occupation and traits screen. Proceed to the appearance screen and select the outfit preset from its dropdown. Start with the build so the occupation's and traits' clothing options are available when the outfit loads.

For a modded build, enable the mods listed in the planner's **Export** dialog in the game before loading the preset.

To use a build on a multiplayer server, enter that server's rules in the planner before exporting. The game checks its own point budget, sleep settings, and clothing availability when you load the presets.
