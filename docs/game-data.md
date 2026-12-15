# Game data

The catalog describes the English vanilla character creator in **42.23.0 Stable**, Steam client build **27379912**. Project Zomboid is by The Indie Stone. [42.23.0 patch notes](https://theindiestone.com/forums/topic/104075-42230-released-patch-notes/) · [Steam build record](https://steamdb.info/patchnotes/27379912/)

## Catalog sources

- Occupations and traits come from the generated character definitions under game install directory `media/scripts/generated/characters/`. The skill list follows the game's registered playable skills, including Long Blade and Spear, which start at zero for every vanilla build.
- Trait and occupation icons use The Indie Stone's artwork from the matching Steam client. [ScottyThePilot's vanilla icon references](https://github.com/ScottyThePilot/pz-buildplanner/blob/c2836237ef591d4979ca0cfa805d5becde4866dd/data/Vanilla.json)
- Appearance options come from the game's hair, beard, and voice definitions, palette values, and standard starting clothing for each body type, occupation, and trait. Presets use the starter wardrobe in the regular character creator. The illustrated preview represents the chosen colors and general shapes.
- Preset formats follow the 42.23.0 character creation screens. The examples and tests use fictional characters.

## Refresh the catalog

Check the current Steam branch and installed game version. Run the extractor against an unmodded installation. For example, these arguments regenerate the current catalog.

    python scripts/refresh_data.py "D:/Steam/steamapps/common/ProjectZomboid" --version 42.23.0 --steam-build 27379912

For a new patch, review the release notes and compare the generated catalog. Check the playable skills, character creation rules, and native preset formats against the new game. Run `node --test`, load one build and one appearance in a disposable game profile, and update the version in the README and documentation.
