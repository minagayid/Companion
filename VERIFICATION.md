# Verification guide

This build targets one desktop user on loopback. The Linux x86-64 tests used Python 3.12, CPU inference and headless Chromium with software WebGL.

## Checks

- Run `python test_recall.py` to check routing for factual questions, open conversation and empty memory.
- Run `.venv/bin/python test_local.py` after setup. This runs Qwen3 for two listening cases, generates WAV files in memory for three speakers, then asks Whisper to recognize a keyword in the English output.
- With the local server running, use a separate Playwright environment to run `python smoke.py`. The test opens a fresh browser context, loads the 3D character, changes clothing, switches views and saves a fictional fact. It reloads the page, asks the model to recall the fact, opens a memory draft, forgets the fact and checks speech activity and interruption. It also checks page width at 360 pixels.
- Optional environment variables for the browser test include TEST_CHROME for a Chromium executable, TEST_WAV for an absolute path to a sample recording containing the word “green” and CAPTURE=1 for screenshots in /tmp. Use only test recordings.

## Interpretation

These checks confirm individual behaviors on a small sample. They do not measure overall model accuracy, sociability, latency, suitability for children, crisis response quality or general speech recognition accuracy. The listening filter can miss indirect advice. Egyptian Arabic phrasing can sound unnatural. The voice is not trained to imitate the player. The mouth follows audio energy and frequency changes, so lip closure may differ from real speech. Characters share a mesh. Some extreme body proportions or camera angles may reveal clothing intersections.

Do not deploy the local server on a public network. A public source repository should include only tracked application files, the CC0 avatar and the vendored renderer with notices. Exclude recordings, settings, browser data, models, caches and virtual environments.
