# Companion

A free, local single-player companion simulator. Customize a fictional adult character, listen to their voice and choose whether you want conversation, advice or room to vent. Designed for non-explicit interaction. This is an experimental game. Generated replies can be inaccurate or inappropriate. Do not rely on it in a crisis or for professional guidance.

## Start on your computer

Use 64-bit Python 3.12 and a current WebGL 2 browser. Allow roughly 6 GB of disk space and preferably 8 GB or more of RAM. These are estimates. CPU inference works, with speed dependent on the computer.

1. Unzip into a writable folder. Keep the files together.
2. On Windows with the Python launcher installed, double-click Companion.bat. On Linux or macOS open a terminal in the extracted folder and run `python3 start.py`. Linux may require the python3-venv package.
3. First startup downloads Python dependencies and about 2.77 GB of model files, then opens http://127.0.0.1:8765 on this machine. Keep the terminal running. Stop with Ctrl+C. Later starts can run offline.
4. For a smaller model use `python3 start.py --lite` on the **first** launch. To change later run `python3 setup.py --lite` or `python3 setup.py`, then restart. Windows users can substitute `py -3.12` for `python3`.

There is no cloud account, API key, subscription or hosted inference. The application is loopback-only. Opening index.html directly skips the runtime. Use a desktop computer to host and play. A phone on the same network cannot connect to this address. Tested on Linux x86-64. Windows and macOS support depends on package wheels and local hardware. If installation fails, keep the console error and run setup again after resolving it. The installer checks model hashes and skips verified files.

## Play

- **Look** changes name, gender, height, build and coloring. Drag the model to rotate it. Double-click to face forward. Switch between portrait, full body and 2D. The 3D variants share one MPFB base. Gender controls reshape the jaw and torso and offer facial hair. The hair presets reuse the same mesh. The 2D view has more distinct styles.
- **Outfit** changes garment colors and patterns in 3D. Glasses and hoops follow the animated head. Sneakers and boots use the shoe color. Skirts and shorts layer over leggings. Freckles are available in 2D.
- **Voice** has Lessac and Ryan for English and Kareem for Arabic. The game matches English and Arabic replies to an installed voice and uses your selection when the language matches. Four tone presets change pitch and timing. Four mood choices influence the face, speech speed and dialogue. Enable Read replies aloud for automatic playback. Stop voice interrupts audio. Lip animation uses live loudness and frequency bands to blend open, rounded and spread mouth shapes. It approximates articulation without phoneme timestamps.
- **Talk** supports typed conversation or microphone drafts of up to 30 seconds. Set the language in Voice first. Press Mic, speak, press Stop and check the draft, then Send. Just listen uses an instruction and a simple question and advice filter. Give advice asks for one practical step. Chat is conversational. Some explicit requests switch modes automatically. These controls are fallible. Scripted fallback is labeled.
- **Memory** stores up to 12 short facts selected by the player. From Talk, choose Save a memory to draft a fact from your last message. Review it and choose Remember. Edit a saved fact and leave the field to save the change. Forget removes it from future memory prompts. Clear chat separately to drop the current transcript. Saved facts and preferences are plain browser storage shared by anyone with access to that profile. To remove everything clear site data for 127.0.0.1. Memory is local to this browser and can be lost when data is cleared.

## How it works

The Python server passes recent dialogue, player-approved facts and character settings to Qwen3-4B through llama.cpp. Lite uses Qwen3-0.6B. A token budget limits recall in long conversations. Faster Whisper tiny handles microphone clips. Piper generates WAV audio. Three.js renders the bundled human rig. Assets are served locally. Chat and audio are handled in memory by the application. No transcript database, telemetry or remote inference is configured. Never expose the server as a public endpoint. There is no multi-user authentication.

## Tests

Run `.venv/bin/python test_local.py` after installation for model and audio checks. For Chromium integration testing, start the server, install Playwright and Chromium separately and run `python smoke.py` in the test environment. Set TEST_CHROME to use a specific browser executable. Tests use fictional facts. Run them with a fresh profile.

## Licensing

Companion application code is offered under GPL-3.0-only. See LICENSE. Three.js r174 and its loaders are MIT licensed, with the notice in vendor/THREE-LICENSE. The [MPFB avatar](https://github.com/met4citizen/TalkingHead#readme) is CC0, supplied as mpfb.glb with unused facial targets and suit textures removed. No other TalkingHead avatars are included.

Weights are downloaded separately under their own terms. See [Qwen3-4B](https://huggingface.co/Qwen/Qwen3-4B-GGUF), [Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF), [Whisper tiny](https://huggingface.co/Systran/faster-whisper-tiny) and the individual Piper voice cards for [Lessac](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/lessac/medium), [Ryan](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/ryan/medium) and [Kareem](https://huggingface.co/rhasspy/piper-voices/tree/main/ar/ar_JO/kareem/medium). Check each voice's terms before redistribution. The GPL covers the game code only.
