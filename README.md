# Companion

A free, local single-player companion. You talk to one fictional adult character, by typing or by voice, and they talk back: replies arrive word by word, they remember what you tell them, they know what time it is where you are, and they pick up the thread the next time you open it. Designed for non-explicit interaction. This is an experimental game: generated replies can be inaccurate or inappropriate. Do not rely on it in a crisis or for professional guidance.

## Start on your computer

Use 64-bit Python 3.12 and a current WebGL 2 browser. Allow roughly 6 GB of disk space and preferably 8 GB or more of RAM. These are estimates. CPU inference works, with speed dependent on the computer.

1. Unzip into a writable folder. Keep the files together.
2. On Windows with the Python launcher installed, double-click Companion.bat. On Linux or macOS open a terminal in the extracted folder and run `python3 start.py`. Linux may require the python3-venv package.
3. First startup downloads Python dependencies and about 2.77 GB of model files, then opens http://127.0.0.1:8765 on this machine. Keep the terminal running. Stop with Ctrl+C. Later starts can run offline.
4. **Choosing the model.** `python3 start.py --model lite` runs the 0.6B (640 MB); `python3 start.py --model 4b` runs the default 2.5 GB one. One command either way: setup fetches only what is missing, keeps what is already there, and remembers the choice in `.model`. `--lite` still works as an alias for older instructions. Before starting, the app compares the model's size against the free memory on the machine and, if it plainly cannot fit, stops and prints the other command instead of being killed for memory.

What it costs, measured rather than guessed: on a single CPU core with the lite model (0.6B, 640 MB), the first word of a reply appears in about a second once the model is loaded, and a short reply finishes in three to four seconds at 7 to 8 tokens per second. The default 4B model is 2.5 GB of weights and needs roughly 3 GB of free memory plus several cores to feel like a conversation; it did not fit on the 2 GB, one-core machine used for those numbers, so it is unmeasured there. **With under 4 GB of free memory or fewer than four cores, start with `--model lite`.** `python bench.py` measures your own machine once the app is running.

There is no cloud account, API key, subscription or hosted inference. The application is loopback-only. Opening index.html directly shows the interface without the runtime, and replies fall back to scripted lines that are labelled as such. Use a desktop computer to host and play. A phone on the same network cannot connect to this address. Tested on Linux x86-64. Windows and macOS support depends on package wheels and local hardware. If installation fails, keep the console error and run setup again after resolving it. The installer checks model hashes and skips verified files.

## What it does

- **Talk** opens first, into the conversation. Replies stream in as the model produces them, with a typing indicator before the first word and the character's expression following the voice. Each reply carries its own numbers: tokens, tokens per second, total time.
- **Continuity.** The transcript is kept in this browser, so closing the tab is not amnesia. Reopen it days later and the thread is still there, separated by a date line, and the first thing they say refers to the gap or to whatever you left unfinished.
- **Memory you control.** Anything you type in Memory is handed to the model with every reply. Separately, the app reads what you say and offers what it noticed: a fact worth keeping, or a thread that is still open ("call my sister back", "the interview on Tuesday"). Nothing is used until you press Keep. Open threads come up once, in an opening line, not in every reply.
- **Openings and check-ins are written locally**, not by the model, so the first line is instant, fits the time of day, and never turns into an assistant's greeting. If you go quiet mid-conversation they say one short line, once, and leave it there: five and a half to nine minutes in, so it never lands on the same beat, and the line depends on what you were saying - no pressure after something heavy, a way back in after a question you asked, an open door otherwise. Turn it off in Voice.
- **Interrupt anything.** Speaking or sending while they talk stops the voice immediately. Escape stops it too. Any reply can be regenerated with Again.
- **Look, Outfit, Voice.** Name, gender, height, build, coloring, hair and dye, garments, glasses and hoops. Mood and tone change the face, pace and pitch. Read replies aloud speaks each sentence as it streams.

## The character on screen

The drawn portrait is the presence and it always works: it is generated from the Look settings, blinks, and is lit from behind by the room.

The full-body 3D rig is included: `mpfb.glb`, the CC0 MPFB base with facial animation targets, 16 MB. Drag to turn, double-click to face forward, and switch between 3D portrait, full body and 2D. The 3D variants share one mesh; hair presets reuse it, and the 2D view has more styles. If the file is ever missing the app hides the 3D switch and keeps the drawn portrait rather than showing an error, so a partial download is not a broken page.

## How it works

The Python server passes recent dialogue, player-approved notes, open threads, the local time and the time since your last message to Qwen3-4B through llama.cpp. Lite uses Qwen3-0.6B. A token budget bounds recall in long conversations. Faster Whisper tiny handles microphone clips, Piper generates WAV audio, Three.js renders the rig when it is present, and assets are served locally. Replies stream over server-sent events from the same process. Chat and audio are handled in memory; there is no transcript database, telemetry or remote inference. Never expose the server as a public endpoint; there is no multi-user authentication.

Notes are read two ways: a set of plain patterns over your own words, which always runs, and one short model call every couple of turns when the model is loaded. Both only ever propose; the player keeps or dismisses.

## Tests

- `python test_notes.py`, `python test_models.py` and `python test_recall.py` need no model: they check note reading, time phrasing, reply filtering, recall routing, and the model chooser's parsing and memory rule.
- `.venv/bin/python test_local.py` after installation runs Qwen3 for two listening cases, generates WAV files in memory for three speakers, then asks Whisper to recognize a keyword in the English output.
- With the local server running, install Playwright and Chromium separately and run `python smoke.py`. It walks the whole surface: opening line, a real exchange, memory surviving a reload, the notebook, drafting a memory, starting over, Look and Outfit, speech activity when voices are installed, and the 360-pixel layout. Set TEST_CHROME to use a specific browser, CAPTURE=1 for screenshots in /tmp.
- `python bench.py` times the model on your own machine while the app runs: first word, total, tokens per second, and the replies it gave.
- `python test_checkin.py` (server running, Playwright installed) checks that the check-in reads the room and that its timing is not a metronome.
- `python test_bargein.py` (server running, Playwright, Piper voices, Whisper files) gives the browser a recorded clip as its microphone, interrupts mid-sentence, and checks that nothing queued resumes and that the interruption becomes a dictation draft. Set FAKE_MIC to a 16 kHz mono WAV.

## Licensing

Companion application code is offered under GPL-3.0-only. See LICENSE. Three.js r174 and its loaders are MIT licensed, with the notice in vendor/THREE-LICENSE. The MPFB avatar (`mpfb.glb`) is CC0 and included as supplied, with unused facial targets and suit textures removed. No other TalkingHead avatars are included.

Weights are downloaded separately under their own terms. See [Qwen3-4B](https://huggingface.co/Qwen/Qwen3-4B-GGUF), [Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF), [Whisper tiny](https://huggingface.co/Systran/faster-whisper-tiny) and the individual Piper voice cards for [Lessac](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/lessac/medium), [Ryan](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/ryan/medium) and [Kareem](https://huggingface.co/rhasspy/piper-voices/tree/main/ar/ar_JO/kareem/medium). Check each voice's terms before redistribution. The GPL covers the game code only.
