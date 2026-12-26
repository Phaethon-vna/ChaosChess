# Chaos Chess

[Tiếng Việt](README.md) · **English**

A 3D property-trading board game for 1–4 players, right in the browser. Short on players? Add bots.

| Mode | How it plays |
|---|---|
| **Three Islands** | 144 tiles spread over three islands, with a mini game every round. After 30 to 100 rounds, the richest player wins. |
| **Medieval** | One 52-tile loop around a castle in old England, with a mini game every three rounds. Win with two colour sets or a Happy Family. |
| **Medieval, relaxed** | Medieval without the mini games and the item bag. Playable on a phone. |

For the rules in English, open the game, switch to English and press **?**. The full guide, [LUAT-CHOI.md](LUAT-CHOI.md), is in Vietnamese only.

## Host a room
Only the host installs anything:

1. Install [Python](https://www.python.org/downloads/) 3.11 or newer and tick **Add python.exe to PATH**.
2. [Download the game (ZIP)](https://github.com/Phaethon-vna/ChaosChess/archive/refs/heads/demo-2.1.zip), right-click it and choose **Extract All**.
3. Double-click `start.bat` in the extracted folder. If Windows asks about the firewall, tick **Private networks** and click **Allow access**.
4. Send your friends the address on the **Mời bạn bè** (invite friends) line. Keep the black window open while you play; its messages are in Vietnamese.

The game opens in Vietnamese. Press **English** on the login page to switch.

## Join a room
Friends only need a browser and an internet connection (for the 3D library and the font).

- **Same Wi-Fi:** open the address the host sent, such as `http://192.168.x.x:8000`.
- **Different homes:** everyone installs [Radmin VPN](https://www.radmin-vpn.com/), joins the same network and opens `http://<host's Radmin IP>:8000`. Radmin only runs on Windows, so phones have to share the host's Wi-Fi.

**Can't get in?** Try `http://localhost:8000` on the host's computer. If that works but friends can't connect, it is usually the firewall: open *Windows Security → Firewall → Allow an app through firewall* and allow Python on both Private and Public.

Anyone on your network who has the address can join, so share it only with people you know.

## Chat and voice
Click the smiley button (T) to type, send emoji or join the voice channel. In voice, choose **Always on** or **Hold to talk** (G). Mute with the mic button or N.

Browsers only allow the microphone on `https` pages. On `http` you can listen; to speak, click **Want to use your microphone?** to move to `https://<same address>:8443`. The host's computer makes its own certificate, so the browser warns you once: click **Advanced → Continue**. The host can speak straight away on `localhost`. Sound travels directly between the players' computers, not through any outside service.

## Display and language
Click ⚙ and open **Display**:

- **Language:** Vietnamese or English. Each player picks their own, even in the same room.
- **Theme:** Light, Dark or Auto (same as your device).
- **Sky and weather:** the sky moves from day to night over the rounds, with rain, storms, snow, fog and wind. It is only for show and changes no rules.
- **Quality:** Light turns off shadows, day and night, and weather. High is the normal level. Ultra adds glowing light, soft shadows and reflections for PCs with a graphics card.
- **Profile backgrounds:** seven pictures unlocked by your record, chosen on your profile card.

The dark theme needs Chrome, Edge or Brave 123 or newer, or Safari 17.5 or newer.

## Profiles
Sign up with a name and password to keep your character, dice, titles and achievements, or click **Play as guest**.

- Profiles are stored in `ho-so.db` on the host's computer, and passwords only as hashes. The game makes a daily copy in the `ChessChaos-sao-luu` folder next to the game folder and keeps 7 days.
- `http` pages are not encrypted, so don't reuse a password from another account.
- Forgot a password? Stop the server and run `python hoso.py` to reset it.

## Work on the game
Plain Python and JavaScript, nothing else to install. Run the tests with `python test_game.py`. Code comments are in Vietnamese.

| File | What it holds |
|---|---|
| `game.py`, `anhquoc.py` | Rules, prices, events; names on the Medieval board |
| `minigames.py`, `castlegames.py`, `bots.py` | Mini games for each board, and the bots |
| `server.py`, `hoso.py`, `chungchi.py` | Network, profiles, the `https` certificate |
| `client.js`, `props.js`, `chars.js`, `dice.js`, `boo.js`, `frames.js`, `stickers.js` | 3D and interface |
| `sky.js` | Day, night and weather |
| `film.js` | Light effects of the Ultra level |
| `nen/` | Profile backgrounds, drawn for the game |
| `sound.js`, `voice.js` | Sound and the voice channel |
| `lang.js`, `en.js` | English version: every new or changed Vietnamese sentence needs its English one in `en.js` |

Music for the whole room: put files in `nhac/ban-co` (board), `nhac/trung-co` (Medieval), `nhac/mini-game` or `nhac/chu-de` (themes). The folder is not uploaded to GitHub; only use music you have the rights to.

## Art and music credits
- **Animals and Three Islands scenery:** [Cube Pets](https://kenney.nl/assets/cube-pets) and [Platformer Kit](https://kenney.nl/assets/platformer-kit) by Kenney, CC0.
- **Medieval board:** [Dungeon](https://kaylousberg.itch.io/kaykit-dungeon-pack), [Medieval Hexagon](https://kaylousberg.itch.io/kaykit-medieval-hexagon), [Adventurers](https://kaylousberg.itch.io/kaykit-adventurers), [Skeletons](https://kaylousberg.itch.io/kaykit-skeletons) by Kay Lousberg and the dragon by [Quaternius](https://quaternius.itch.io/lowpoly-animated-monsters); hammer, shield and spellbook also by Quaternius ([1](https://opengameart.org/content/lowpoly-medieval-weapons), [2](https://opengameart.org/content/low-poly-rpg-pack)), CC0.
- **Board music:** from OpenGameArt, CC0; track names and authors are in [music/NGUON.txt](music/NGUON.txt).
- **Bangboo:** [Eous](https://sketchfab.com/3d-models/bangboo-01-eous-a3dbb1c10b4c4f1b97a47fa798239af9) by OSad, [Mafiboo](https://sketchfab.com/3d-models/bangboo-d4098d84abfe4829a4b44eba3ad0eb6c) by Freen3i, [Luckyboo](https://sketchfab.com/3d-models/luckyboo-fanart-ea0956048ce341268de33163d211c2e7) by lollidrops, [Eggmanboo](https://sketchfab.com/3d-models/bangboo-eggman-91e047d198f24a7aa2ee9c18f86f8eaa) by Huses, [Maidboo](https://sketchfab.com/3d-models/bangboo-zzz-maid-a36a4558f2774799816c30a2cc0bc2e8) by SHO4K, [Depressedboo](https://sketchfab.com/3d-models/depressedboo-zenless-zone-zero-58f5c1cf1b224b168901a35da95cee84) by identitp; licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and edited for size, materials and movement. [Sharkboo](https://sketchfab.com/3d-models/zenless-zone-zero-bangboo-sharkboo-e152f14c33a145f39fbed38f206e2143) by junxuan is not under that licence: it is the host's private file, with fewer triangles, and is not redistributed. Bangboo are designed by HoYoverse (Zenless Zone Zero); this is a fan project and is not for sale. The files are not in this repository: download the GLB versions and put them in `bangboo/` as `eous.glb`, `mafia.glb`, `lucky.glb`, `eggman.glb`, `maid.glb`, `gloom.glb`, `shark.glb`. Any that are missing simply don't appear.
