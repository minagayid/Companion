# Verification guide

This build targets one desktop user on loopback. What follows separates what was actually run from what was only reasoned about, because the two are not the same thing.

## Measured speed on this machine (one CPU core, 2 GB RAM)

`python bench.py`, three ordinary turns, lite model `Qwen3-0.6B-Q8_0`:

| turn | first word | total | tokens | tok/s |
| --- | --- | --- | --- | --- |
| 1 (includes model load) | 19.6 s | 21.5 s | 21 | 2.4 |
| 2 | 1.1 s | 3.1 s | 21 | 6.9 |
| 3 | 1.0 s | 3.6 s | 28 | 7.8 |

That is the smallest thing this can run on. More cores scale roughly with the thread count the runtime asks for (it uses up to six).

The default 4B model was **not measurable here**: `Qwen3-4B-Q4_K_M.gguf` downloaded and its sha256 matches `assets.json`, but llama.cpp was killed by the out-of-memory killer during load at n_ctx 4096, 256 and 128, on a machine with 1.7 GB available and 2.5 GB of weights. Nothing here says how it behaves on a desktop with 8 GB and six cores; it says this box cannot answer that question, and that a user with 2 GB cannot run it either.

## Run on Linux x86-64, Python 3.10, headless Chrome (software WebGL)

- `python test_notes.py` and `python test_recall.py`: 20 unit checks over note reading, time phrasing, just-listen filtering, think-block removal, repeated openings and recall routing. Passing.
- `python smoke.py` against a running server with Qwen3-0.6B-Q8_0: opening line, one real exchange, memory kept and surviving a reload, the notebook sections, drafting a memory, starting over, Look and Outfit, and the 360-pixel layout. Passing.
- Streaming was exercised end to end on that model: the reply arrives as `delta` events, the client paints them with a caret, and the finished turn records tokens, tokens per second and elapsed time (1.1 to 2.6 tok/s on the machine used; the 4B default will be slower).
- The notebook was exercised with and without the model: `POST /extract` returned `My dog is called Biscuit.`, `I live in Alexandria.` and the open thread `call my sister back about the money | tomorrow`.

## Not run here

- Qwen3-4B, the default model: it was downloaded and hash-checked, but it does not fit in this machine's memory, so the default path is unmeasured here for speed and for quality. Every prompt path is shared with the 0.6B run, so the plumbing is exercised; the output quality and the latency at that size are not.
- Piper speech and Whisper dictation: the voices and the Whisper model were not installed, so `test_local.py` and the speech assertions in `smoke.py` were skipped (they are conditional on the voices being present).
- The 3D rig: `mpfb.glb` was added to the repository after most of this work, and the browser checks were run both without it (drawn presence, 3D switch hidden) and with it (rig loads, portrait framing, switch between 3D and 2D). The morph-target animation of the rig itself was not re-verified frame by frame here.
- Arabic conversation quality, and the Egyptian Arabic phrasing in the prompt.

## Interpretation

The 0.6B model, on one core, answers in seconds but talks like a small model: it repeats itself, and it slips into assistant phrasing ("let me know if there is anything I can help with") that the prompt explicitly forbids. The repeated-opening guard is unit-tested and did trip during the earlier runs, where the model opened two replies in a row with the same time of day; in the bench above the replies did not begin with a time of day, so it had nothing to remove.

These checks confirm individual behaviours on a small sample. They do not measure overall model accuracy, sociability, latency, suitability for children, crisis response quality or general speech recognition accuracy. The listening filter can miss indirect advice. Note reading is deliberately shallow: it proposes, the player decides, and a wrong proposal costs one click. Openings are written from templates, so they are consistent rather than clever. The mouth follows audio energy and frequency changes, so lip closure may differ from real speech. Characters share a mesh. Some extreme body proportions or camera angles may reveal clothing intersections.

Do not deploy the local server on a public network. A public source repository should include only tracked application files, the vendored renderer with notices, and the optional CC0 avatar. Exclude recordings, settings, browser data, models, caches and virtual environments.
