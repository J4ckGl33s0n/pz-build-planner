# Game data

The catalog describes the English vanilla character creator in **42.23.0 Stable**, Steam client build **27379912**. Project Zomboid is by The Indie Stone. [42.23.0 patch notes](https://theindiestone.com/forums/topic/104075-42230-released-patch-notes/) · [Steam build record](https://steamdb.info/patchnotes/27379912/)

## Catalog sources

- Occupations and traits come from the generated character definitions under game install directory `media/scripts/generated/characters/`. The skill list follows the game's registered playable skills, including Long Blade and Spear, which start at zero for every vanilla build.
- Trait recipe lists and starting knowledge come from `GrantedRecipes` in `character_traits.txt`, with recipe names from the English translations. Foraging values come from `media/lua/shared/Foraging/forageSkills.lua`.
- The gameplay effects in `site/trait-notes.mjs` summarize the matching client's Java and Lua behavior. Jetmax937's Workshop mod inspired the detailed tooltips. [Detailed Descriptions for Occupations and Traits](https://steamcommunity.com/sharedfiles/filedetails/?id=3387957272)
- Trait and occupation icons use The Indie Stone's artwork from the matching Steam client. [ScottyThePilot's vanilla icon references](https://github.com/ScottyThePilot/pz-buildplanner/blob/c2836237ef591d4979ca0cfa805d5becde4866dd/data/Vanilla.json)
- Appearance options come from the game's hair, beard, and voice definitions, palette values, and standard starting clothing for each body type, occupation, and trait. The rotatable preview uses the game's body, hair, beard, and clothing meshes and textures in a fixed idle pose.
- Preset formats follow the 42.23.0 character creation screens. The examples and tests use fictional characters.

## Supported mods

Somewhat Traits and Somewhat Traits Skills use the English character definitions in the Workshop item's `42.15` folders at Steam manifest `4680465023363315204`. Costs and skill bonuses come from the script definitions. Trait exclusions include the Lua-defined pairs between supported traits. Enable Somewhat Traits Core in the game when using the main module. Somewhat Traits Skills can be enabled independently. [Somewhat Traits on Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=3498347699)

The planner displays the original Somewhat Traits icons when the main module is enabled. The Workshop listing credits clementine for the trait artwork. Run this command with the path to the Workshop files to refresh the bundled stylesheet. [Workshop artwork credits](https://steamcommunity.com/sharedfiles/filedetails/?id=3498347699)

    node scripts/refresh_mod_icons.mjs "<Steam library>/steamapps/workshop/content/108600/3498347699/mods/SomewhatTraits/42.15/media/ui/Traits"

To add a supported mod, register its traits and occupations in `site/mods.mjs` using the same fields as the vanilla catalog. Use lowercase, namespaced IDs for new entries and the existing ID when updating a vanilla entry.

## Refresh the catalog

Check the current Steam branch and installed game version. These arguments regenerate the current catalog and preview asset bundle from an unmodded installation.

    python -B scripts/refresh_data.py "D:/Steam/steamapps/common/ProjectZomboid" --version 42.23.0 --steam-build 27379912

For a new patch, review the release notes and compare the generated catalog. Check the playable skills, character creation rules, trait effects in `site/trait-notes.mjs`, and native preset formats against the new game. Run `node --test`, load one build and one appearance in a disposable game profile, and update the version in the README and documentation.
