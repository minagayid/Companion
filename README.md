# Companion

![Companion chat view with a scripted greeting, voice controls and chat modes](docs/previews/overview.jpg)

*Local interface in scripted fallback mode. No message was sent to a model provider.*

## Choose where your messages go

```mermaid
flowchart LR
    A["Chat window"] --> B["Choose provider"] --> C["Local model"]
    B --> D["Hosted model"]
    style A fill:#16324f,stroke:#16324f,color:#fff
    style C fill:#d1fae5,stroke:#0f766e,color:#134e4a
```

For a local session, explicitly select the local provider and setup path together
(on POSIX: `COMPANION_PROVIDER=local python3 start.py --local`). The `--local`
flag alone does not override a previously stored key or a provider environment
setting in the server. Check the provider shown in the header before sending
a fictional greeting; do not send private material unless the local-only path
has been confirmed. The hosted mode sends messages to an external service.

**What is verified, and where.** The three modes were measured on the hosted
path on 29 Dec - Just listen 6/6, Give advice 5/6, Chat 6/6 over eighteen turns -
in [VERIFICATION.md](VERIFICATION.md), together with two defects that measurement
found and fixed. The page and the conversation path are verified:
three real turns streamed through `/chat/stream` from `qwen/qwen3.8-27b` on Groq at
128-341 tok/s, with the provider printed in the header and on every reply (commit
`d56f8de`), and the layout checked at 1440x900 and 430x880 in Chrome. The **local
llama.cpp path is not verified on this machine**: it has 1.9 GB of memory and no
llama.cpp runtime, so neither Qwen3-4B (about 3 GB) nor the 0.6B lite build was
run here. The 38-second fresh-clone figure below was measured on an earlier
machine, not this one. The intended local path is opt-in with an explicit
local provider and `--local`; the hosted path was the one verified here.

On an earlier machine, the local installer fetched the model, three voices and
the speech model in 38 seconds on a fast connection, and answered its first
message straight after. This historical Python 3.10 measurement is not a
startup-time guarantee on another machine.

A free, single-player companion you actually talk to: one fictional adult character who answers by text or voice, remembers what you tell them with your consent, knows what time it is where you are, and picks the thread back up the next time you open it.

The default launcher prefers hosted chat when a key is available and otherwise
starts local setup. Hosted requests send dialogue/context and, when used,
microphone clips to the selected provider; the provider's own data terms apply.
Explicitly selecting the local provider after model setup is intended to run
chat and audio on your computer without a hosted key. That path was measured
historically, not on the current machine. Verify the displayed provider.

It is an experimental game. Generated replies can be inaccurate or inappropriate. Do not rely on it in a crisis or for professional guidance.

## Run it

**The hosted path needs no local chat-model download or GPU.** With a valid
key and provider availability, it is intended for computers with less memory:

```
git clone https://github.com/minagayid/Companion.git
cd Companion
python3 start.py
```

The launcher reads COMPANION_API_KEY or a stored key; if neither is present,
an interactive run asks for a key. A supplied key is saved to
`.companion-key` (git-ignored, chmod 600 where supported). Leaving it blank
starts local setup. The header shows which model answered
(`groq · qwen/qwen3.8-27b` by default), and each reply carries its own provider
and speed. Hosted availability and free quota are not guaranteed.

**For the intended local-only path**, explicitly select the local provider.
Initial setup downloads assets; later runs can use the installed files.
This POSIX example avoids selecting a hosted provider through a saved key:

```
COMPANION_PROVIDER=local python3 start.py --local
```

In Windows PowerShell, set `$env:COMPANION_PROVIDER = "local"` before
`py -3.12 start.py --local`. Confirm the provider in the header before sending
anything private. The command is documented from source, not freshly exercised.

That is the llama.cpp path: it needs about 4 GB of free memory, downloads Qwen3 on
first start, and is the path this repository's local numbers were measured on. It
is opt-in because a default that needs a runtime and 4 GB is a broken first minute
on the laptop that does not have them.

**What you need before you start**

- 64-bit Python 3.10 or newer (3.12 recommended), with `venv`. On Debian or Ubuntu that is `sudo apt install python3-venv`.
- A current browser with WebGL 2 (any recent Chrome, Firefox, Safari or Edge).
- Local model disk: about 3.3 GB for 4B, or about 1.2 GB with `--model lite`.
- Local model memory: 4 GB free or more for 4B, 2 GB for `lite`. Cores help a lot; one core works but answers slowly.
- No GPU is required for the documented CPU path. First local setup needs internet to download models; later local runs can use installed assets. Hosted runs instead need network and a provider key.

**One command**

```
git clone https://github.com/minagayid/Companion.git
cd Companion
python3 start.py
```

That starts the hosted path if a key is found or supplied; otherwise it runs local setup, which can install dependencies, download the model and voices, and check memory. The server opens http://127.0.0.1:8765. Keep the terminal open; Ctrl+C stops it.

For the intended local Lite model, on a computer with less than 4 GB free or fewer than four cores (POSIX):

```
COMPANION_PROVIDER=local python3 start.py --local --model lite
```

Windows: use `py -3.12 start.py` instead of `python3 start.py`, or double-click `Companion.bat`.

**What it should look like when it works**

The page opens on the conversation: the character lit on the left, their first line set in serif on the right. The line at the top right identifies the active provider and model, for example `local · Qwen3-4B-Q4_K_M` on the local 4B path or `groq · qwen/qwen3.8-27b` on the hosted default. The room's light follows your clock (sodium at night, cooler at dawn). Type something and the reply arrives word by word, with a small line under it giving tokens, tokens per second and seconds.

## If it does not work

| What you see | What it means | What to do |
| --- | --- | --- |
| `needs about 3.4 GB of free memory and this computer reports 1.8 GB` | The local 4B model cannot fit. The app stops instead of being killed. | Select the local Lite path above. |
| Top right says `SCRIPTED · MODEL NOT LOADED` and replies are labelled scripted | The model file is missing or did not load. The interface still works. | Re-run `python3 start.py` and watch the terminal for the reason, then `python3 setup.py --model lite` if the download failed |
| `ModuleNotFoundError: No module named 'piper'` or a voice error in the terminal | The voice packages did not install. | `python3 setup.py` again, inside the project folder, with the same Python |
| The Voice tab has no voices, or "Hear sample" does nothing | Voice files are missing, or the browser blocked audio before you clicked. | Re-run setup, then click Hear sample once (browsers require a click before sound) |
| The mic button says the microphone is unavailable | The browser has not been given permission, or you opened the page as a file. | Open http://127.0.0.1:8765 (not `index.html`), allow the microphone when asked, and check the site is not blocked in browser settings |
| `OSError: [Errno 98] Address already in use` | Another copy is already running on port 8765. | Close the other terminal, or `pkill -f serve.py` |
| The 3D view is missing | `mpfb.glb` is not next to `index.html`. The drawn portrait is the fallback. | Re-clone, or copy `mpfb.glb` into the folder |
| Answers take a very long time | Local inference may be limited by model size or CPU. | Select the local Lite path above, or measure the running model with `python bench.py`. |
| Arabic speech sounds wrong | The Arabic voice is slower by nature and the tone presets stretch it further. | Try tone Natural, or the English voice for English replies |

## What it does

- **Talk** opens first, into the conversation. Replies stream in word by word, with a typing indicator before the first one and the character's expression following the voice. Each reply carries its own numbers.
- **Continuity.** The transcript is kept in this browser, so closing the tab is not amnesia. Reopen days later and the thread is still there, separated by a date line, and the first thing they say refers to the gap or to whatever you left unfinished.
- **Memory you control.** Facts you type in Memory are handed to the model with every reply. Separately, the app reads what you say and offers what it noticed: a fact worth keeping, or a thread still open ("call my sister back", "the interview on Tuesday"). Nothing is used until you press Keep. An open thread comes up once, in an opening line, and then not again.
- **Modes.** Just listen keeps the reply to a reflection with no questions and no advice; Give advice asks for one concrete step; Chat asks before it solves. Each one is checked on the finished reply, and if the model cannot hold the shape after one retry the app says so in a labelled line instead of pretending.
- **Openings and check-ins are written locally**, not by the model, so the first line is instant, fits the time of day, and never turns into an assistant's greeting. If you go quiet mid-conversation they say one short line, once, five and a half to nine minutes in, and it depends on what you were saying. Turn it off in Voice.
- **Interrupt anything.** Tapping the mic or sending while they talk stops the voice immediately; Escape stops it too. Any reply can be regenerated with Again.
- **Look, Outfit, Voice.** Name, gender, height, build, coloring, hair and dye, garments, glasses and hoops. Mood and tone change the face, pace and pitch. Read replies aloud speaks each sentence as it streams. These live in a drawer behind `Look & voice`, so the first screen is the person and the conversation, not a settings panel.

## Where the reply comes from

The launcher prefers a hosted provider when a key is available; otherwise
it runs local model setup. The server resolves the provider using
COMPANION_PROVIDER first, then the presence of a key. The `--local` launcher
flag alone does not force the server provider. Explicitly set it to local and
verify the header for a local-only session.

```bash
COMPANION_PROVIDER=groq COMPANION_API_KEY=... python3 start.py
# or: COMPANION_PROVIDER=openrouter COMPANION_API_KEY=...
```

- `local` - llama.cpp in this process, intended to use installed local assets without a hosted key or provider request.
- `groq`, `openrouter` - any OpenAI-compatible endpoint. `COMPANION_API_MODEL`
  picks the model; `COMPANION_API_BASE` points the provider at another endpoint,
  which is how the path is tested without spending quota.
- The header reads `groq · qwen/qwen3.8-27b` (or `local · <model>`) when a
  model is answering, and `scripted · model not loaded` when nothing is. Each
  reply's own line carries the provider too, so a screenshot cannot claim model
  output it did not get.
- The scripted replies are the fallback for when the provider is unreachable, and
  they are labelled as scripted wherever they appear.

Keys can be read from the environment or stored in the git-ignored
`.companion-key` file by the launcher. Delete that file when no longer needed;
never commit or share it.

## Choosing the model

For local model selection, use `COMPANION_PROVIDER=local python3 start.py --local --model 4b` (local model default, 2.5 GB) or replace `4b` with `lite` (0.6B, 640 MB). One command either way: setup fetches only what is missing, keeps what is already there, and remembers the choice in `.model`. Before starting, the app compares the model's size against the free memory on the machine and, if it plainly cannot fit, stops and prints the other command.

What it costs, measured rather than guessed: on a single CPU core with `lite`, the first word of a reply appears in about a second once the model is loaded, and a short reply finishes in three to four seconds at 7 to 8 tokens per second. The default 4B needs roughly 3 GB of free memory plus several cores to feel like a conversation; it did not fit on the 2 GB, one-core machine used for those numbers, so it is unmeasured there. **With under 4 GB free or fewer than four cores, select the local Lite path explicitly if using local inference.** `python bench.py` measures your own machine once the app is running.

## The character on screen

The drawn portrait is the presence and it always works: it is generated from the Look settings, blinks, and is lit from behind by the room.

The full-body 3D rig is included: `mpfb.glb`, the CC0 MPFB base with facial animation targets, 16 MB. Drag to turn, double-click to face forward, and switch between 3D portrait, full body and 2D. The 3D variants share one mesh; hair presets reuse it, and the 2D view has more styles. If the file is ever missing the app hides the 3D switch and keeps the drawn portrait rather than showing an error, so a partial download is not a broken page.

## How it works

In local mode, the Python server passes recent dialogue, player-approved notes,
open threads, local time and elapsed time to Qwen3 through llama.cpp (4B or Lite
0.6B); Faster Whisper tiny transcribes microphone clips. Hosted mode sends
conversation/context and speech transcription requests to the configured
provider instead. Piper generates WAV audio locally when installed. Three.js
renders the rig. Replies stream over server-sent events. The browser retains
the transcript; the server handles chat/audio in memory. Do not assume hosted
provider retention or confidentiality from this repository. Never expose the
server as a public endpoint; there is no multi-user authentication.

Notes are read two ways: a set of plain patterns over your own words, which always runs, and one short model call every couple of turns when the model is loaded. Both only ever propose; the player keeps or dismisses.

## Tests

- `python test_notes.py`, `python test_models.py` and `python test_recall.py` need no model: note reading over a corpus of ordinary speech, time phrasing, reply filtering, recall routing, and the model chooser's parsing and memory rule.
- `python bench.py` times the model on your own machine while the app runs.
- `bench/kaggle-4b.ipynb` measures the default 4B model on a free Kaggle GPU or CPU: import it in Kaggle, turn on Internet, Run all. It prints the first-word time, tokens per second and the replies, and it is the only way to answer the 4B question on a machine bigger than a laptop.
- With the server running and Playwright installed: `python smoke.py` walks the whole surface; `python test_checkin.py` checks the check-in reads the room and is not a metronome; `python test_threads.py` follows one open thread from notice to asked; `python test_bargein.py` interrupts mid-sentence with a recorded microphone and checks the queue empties.
- `.venv/bin/python test_local.py` runs Qwen3 and the audio stack directly, after installation.

## Licensing

Companion application code is offered under GPL-3.0-only. See LICENSE. Instrument Serif and Instrument Sans are SIL OFL 1.1, IBM Plex Sans Arabic is SIL OFL 1.1; the font files are in `vendor/fonts` with their licences, so the page needs no network to look right. Three.js r174 and its loaders are MIT licensed, with the notice in vendor/THREE-LICENSE. The MPFB avatar (`mpfb.glb`) is CC0 and included as supplied, with unused facial targets and suit textures removed. No other TalkingHead avatars are included.

Weights are downloaded separately under their own terms. See [Qwen3-4B](https://huggingface.co/Qwen/Qwen3-4B-GGUF), [Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF), [Whisper tiny](https://huggingface.co/Systran/faster-whisper-tiny) and the individual Piper voice cards for [Lessac](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/lessac/medium), [Ryan](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/ryan/medium) and [Kareem](https://huggingface.co/rhasspy/piper-voices/tree/main/ar/ar_JO/kareem/medium). Check each voice's terms before redistribution. The GPL covers the game code only.
