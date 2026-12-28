# 銀海戰記 RPG · Silver Sea Chronicle RPG

An ATB mech RPG version of [銀海戰記](https://ywchen0711.github.io/silversea/), itself spun off from [鋼魂戰線 Iron Front](https://ywchen0711.github.io/ironfront/). It reuses Iron Front's battle engine, 3D wanzers and maps; the portraits are painted with the local Animagine XL pipeline used for 灰燼誓約 (`tools/ai_paint.py`, tags in `art/cast.json`).

**Play:** https://ywchen0711.github.io/silversea-rpg/

- **Setting:** 2103, six years after the war in Iron Front. North and South have become the Ares Federation, but the peace is fragile. Gulls, a squad of mixed northern and southern pilots, are drawn into a conspiracy around the Guardian Act and the Shepherd, an unmanned defence network built from the Ark's designs.
- **Story:** eight chapters and forty missions. Themes: politics, love, justice and sacrifice.
- **Choices:** decisions in the story set flags, bonds and a justice/order lean. They change later scenes and the epilogue, including the romance ending.
- **Squad talks:** the base's 隊員 tab holds 35 conversations that unlock with progress and bond level, some of them group scenes.
- **Portraits with expressions:** every character has five faces (plain, smile, angry, sad, surprised), painted with img2img over their portrait (`tools/ai_faces.py`). Story lines pick one with `名字:笑|…`.
- **In-battle dialogue:** every mission has lines at the start, on turn 3 and when the boss joins the fight; pilots speak when their machine goes down.
- **Encyclopedia (圖鑑):** open from the title screen, the base or mid-battle. 「故事至今」 summarises every finished mission and shows the current situation, the squad's bonds and your justice/order lean. Character pages switch between expressions.
- **Exploration:** each mission is a long map. Your lead mech walks it (tap the ground, or arrow keys / WASD). Random encounters grow likelier the longer you walk; supply crates hold repair kits, ammo and money. The ★ is the key battle (the commander, or the strongest unit), preceded by a field repair.
- **ATB battles:** side view, party of four mechs on the right and enemies on the left. Gauges fill by speed (legs, boosters, evasion, control, weight); the clock stops while you choose. Commands: 攻擊 / 武器 (some weapons hit every enemy) / ✦ 專屬技 / 道具 / 防禦 / 撤退.
  - **Morale** (60–150): it rises with hits and kills, and falls when friends go down. A friend with bond 5 or more who goes down makes the others angry instead.
  - **Signature skills:** one per pilot, once per battle at high morale.
  - **Combo attacks:** a friend with bond 3 or more may join your attack.
  - **Cover:** a friend with bond 5 or more takes the hit for a badly damaged comrade.
  - Shared EXP (more for stronger foes), money and salvage after each win; damage stays until camp.
- **Guidance:** the camp shows 「📌 目前要做什麼」 for the next mission (a spoiler-free hint per mission, the goal, level and supply advice) and the last mission's recap; the field has a ❓ help box and shows where the ★ is. The 📜 劇情・人物 tab lists the story so far and everyone met; character cards (portrait, profile unlocked as the story goes, signature skill) pop up for each chapter's new faces and every new squad member.
- **Speed:** walking is quick and holding an arrow key keeps walking; in battle, 🤖 auto and ⏩ ×1/×2/×4 sit at the top right, and auto-won skirmishes skip the result box.
- **Walkable camp:** the camp is a small map. Squad mechs stand around: walk up to one to chat (135 camp conversations that change by chapter; 💬 marks an important bond talk). The 🛒 shop, 🔧 hangar and 📖 archive stand on the map; the road south sets off, the east path goes on patrol; ☰ opens the full menu.
- **Field scenes:** every mission map has two ！ spots on the way to the ★; stepping on one plays a short scene (80 in all), some with choices.

Story text is in Chinese only.

- **Keyboard:** arrows / WASD walk (hold to keep walking); Enter, Space or Z talks to whoever is in front and advances dialogue; arrows + Enter pick choices, buttons and battle commands, Esc / X goes back; I items, H hint, Q / E turn the view, Esc opens the camp menu; in battle A toggles auto and F the speed.

Dev:
- `node tools/test.mjs` checks the data, every story line, the conditions and flags, and builds every map.
- `node tools/rpgsim.mjs` plays every mission headless (five encounters and the key battle, auto on both sides) and prints the win rates.
- `node tools/rpgtest.mjs [dir]` browser run: camp, field, encounter, a manual command, the key battle, on to mission 2.
- `node tools/keytest.mjs [dir]` plays with the keyboard only: title, story, camp talk, menu, setting off, battle commands.
- `node tools/codextest.mjs` opens every encyclopedia tab.
