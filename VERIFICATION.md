# Verification guide

This build targets one desktop user on loopback. What follows separates what was actually run from what was only reasoned about, because the two are not the same thing.

## Run on Linux x86-64, Python 3.10, headless Chrome (software WebGL)

- `python test_notes.py` and `python test_recall.py`: 20 unit checks over note reading, time phrasing, just-listen filtering, think-block removal, repeated openings and recall routing. Passing.
- `python smoke.py` against a running server with Qwen3-0.6B-Q8_0: opening line, one real exchange, memory kept and surviving a reload, the notebook sections, drafting a memory, starting over, Look and Outfit, and the 360-pixel layout. Passing.
- Streaming was exercised end to end on that model: the reply arrives as `delta` events, the client paints them with a caret, and the finished turn records tokens, tokens per second and elapsed time (1.1 to 2.6 tok/s on the machine used; the 4B default will be slower).
- The notebook was exercised with and without the model: `POST /extract` returned `My dog is called Biscuit.`, `I live in Alexandria.` and the open thread `call my sister back about the money | tomorrow`.

## Not run here

- Qwen3-4B, the default model: it needs 2.77 GB of weights and was not downloaded in this environment. Every prompt path is shared with the 0.6B run, but its output quality and speed on this hardware are unmeasured.
- Piper speech and Whisper dictation: the voices and the Whisper model were not installed, so `test_local.py` and the speech assertions in `smoke.py` were skipped (they are conditional on the voices being present).
- The 3D rig: `mpfb.glb` was added to the repository after most of this work, and the browser checks were run both without it (drawn presence, 3D switch hidden) and with it (rig loads, portrait framing, switch between 3D and 2D). The morph-target animation of the rig itself was not re-verified frame by frame here.
- Arabic conversation quality, and the Egyptian Arabic phrasing in the prompt.

## Interpretation

These checks confirm individual behaviours on a small sample. They do not measure overall model accuracy, sociability, latency, suitability for children, crisis response quality or general speech recognition accuracy. The listening filter can miss indirect advice. Note reading is deliberately shallow: it proposes, the player decides, and a wrong proposal costs one click. Openings are written from templates, so they are consistent rather than clever. The mouth follows audio energy and frequency changes, so lip closure may differ from real speech. Characters share a mesh. Some extreme body proportions or camera angles may reveal clothing intersections.

Do not deploy the local server on a public network. A public source repository should include only tracked application files, the vendored renderer with notices, and the optional CC0 avatar. Exclude recordings, settings, browser data, models, caches and virtual environments.
