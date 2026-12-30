# Verification guide

This build targets one desktop user on loopback. What follows separates what was actually run from what was only reasoned about, because the two are not the same thing.

## Voice path, run for the first time on this machine

Piper `piper-tts==1.3.0` with `en_US-lessac-medium` and `ar_JO-kareem-medium` (both downloaded, sha256 verified against `assets.json`), measured through `POST /speak` on one core:

| text | synth | audio | rate |
| --- | --- | --- | --- |
| English, 77 chars | 1.45 s (first call, loads the voice) | 4.66 s | 22 050 Hz |
| English, 49 chars | 0.26 s | 2.69 s | 22 050 Hz |
| Arabic, 70 chars | 1.69 s | 9.53 s | 22 050 Hz |

All three are non-silent (RMS 4 500-6 800). In the browser the analyser driven by the playing audio reached 0.95 peak mouth opening, so the lip animation follows real speech rather than a guess. Sentence-by-sentence streaming was checked by feeding two deltas plus the end of the stream: two `/speak` requests, two sentences, one continuous mouth track. Arabic audio is long relative to its text because Kareem speaks slowly; the tone presets change pace and pitch on top of that.

## Two ways to run the browser checks

- With a model: `python smoke.py`. Complete, but on one core a single reply can take a minute, so the whole run is slow.
- Scripted: start the server with `COMPANION_MODEL=none.gguf python serve.py` and run `python smoke.py`. It covers the same surface except the model's own output, asserts the scripted reply is labelled, and finishes in about twenty seconds. This is the run used to check the notebook and the voice above: it reported two noticed facts (`My dog is called Biscuit.`, `I live in Alexandria.`) and one `/speak` request from the preview button.

## The notebook on ordinary speech

A corpus of 19 lines - how someone actually types to a companion, plus neutral lines that must produce nothing - is in `test_notes.py` (`OrdinarySpeech`). Before the wider rules it read 3 of the 14 real cases and raised one false thread from "I should probably go to bed"; it now reads all 14 and raises none on the neutral lines. It also stopped calling a verb a name ("my sister is calling me" used to become the fact "My sister is calling.").

What it reads: names and relationships, places, a move, work, tastes, habits, ages, routines, situations with other people ("my manager keeps moving the deadline"), and the same shapes in Egyptian Arabic (اسمي، أختي اسمها، ساكن في، بحب، بكره). Threads come from intentions and requests ("I need to", "she wants me to"), and from dated appointments ("the interview is on tuesday at 10" becomes the thread `the interview` with `tuesday at 10` attached). A time inside a long thread is lifted out; inside a short one it stays, because "Did you get to come over sunday" reads better than "Did you get to come over".

What it still misses, honestly: anything phrased without those shapes, facts stated as questions, and most third-person narration. It is a reader of patterns, not a listener; the model pass, when the model is loaded, is what covers the rest.

## The check-in, run in the browser

`test_checkin.py` drives the running app with no model. It found that the first version asked the same three sentences in every situation, which is what a timer sounds like. The check-in is now a pure function of what was last said: after a heavy turn it asks nothing ("Still here. You do not have to fill the quiet."), after a question it offers a way back ("Do you want to take that any further?"), and otherwise it is an open door that changes with mood. Timing was measured over forty samples: 5.6 to 8.8 minutes, mean 7.2, instead of a fixed six. Once per session, off-switchable in Voice.

What this does not prove: that it feels like a person. That is a judgement about a sentence in a room, and the only test of it is someone sitting with it for an evening.

## An open thread, end to end

`test_threads.py` drives the whole loop in the browser with no model: one line about calling a sister back produces the thread `call my sister back about the money` with `tomorrow` attached in the Memory tab; reopening five seconds later says nothing new, because you were just there; reopening three hours later opens with "Still up. Did you get to call my sister back about the money?"; three hours after that it opens with something else, because the thread has been asked once and is marked asked. It also removed a redundant write on page close that was resetting "last spoke" every time the tab went away.

## Do the three modes change anything? (measured, and the answer is uncomfortable)

The same two-turn conversation ("my colleague took credit for my project", "I do not know what to say to him on Monday") was run in each mode against Qwen3-0.6B, twice per mode.

- **Just listen** holds: no questions, no advice in any of the four replies, because the filter removes them after generation.
- **Give advice** does not hold: the model answered "I'm sorry, but I can't help with that" and, on retry, "I don't know what to say, but I'm here for you." No step in either. One reply was nothing but assistant-speak, was stripped to nothing, and now falls back to the app's labelled scripted step.
- **Chat** does not hold: no question in any reply, so "ask before solving" is a promise the prompt makes and the model does not keep at this size.

What is in the code now: a stripper for the lines a companion would never say ("let me know if there is anything else", "I'm here to help"), a per-mode contract checked on the finished reply, and one retry with a tighter instruction when the contract fails. The contract is unit-tested (six checks). At 0.6B the retry does not rescue Give advice or Chat; whether the 4B keeps them is exactly the measurement that needs the bigger machine.

Chat is now enforced the same way Just listen is: the finished reply is checked for a question, one retry is allowed, and if it still will not ask, the reply is withheld and the app says "scripted reply · the model could not hold this mode" rather than pretending. Against the 0.6B that is what happens on ordinary complaints - the honest outcome, not a good one.

So the state is: Just listen holds on the model's own output, Give advice and Chat fall back to their labelled scripted lines when the model will not hold the shape, and nothing in the interface claims otherwise.

## The same three modes on the hosted model, measured (29 Dec)

The paragraph above is a 0.6B result on the local path. The hosted path answers with
`qwen/qwen3.8-27b` on Groq, and that is the path the launcher takes by default, so it
was measured the same way: three conversations, two turns each, the same two lines
about a colleague taking credit for the work, driven through the same `chat()` call
the server uses. Every reply was checked with `contract()`.

| Mode | Held its contract | Withheld (labelled) | Notes |
| --- | ---: | ---: | --- |
| Just listen | 6 / 6 | 0 | no question, no advice in any reply |
| Give advice | 5 / 6 | 1 | one turn withheld after the retry; the app said so |
| Chat | 6 / 6 | 0 | every reply ended with a question |

Two defects were found while measuring, and both were in the code rather than the model.

1. **The hosted retry did not carry the rules.** `enforce()` sends one more request
   when a reply breaks its mode. On the local path that request is the whole prompt;
   on the hosted path it was only a flattened transcript plus the strict cue, with no
   rules, no mode cue and no situation. Give advice fell back on the first
   conversation it was tried on because of it. The retry now carries the same system
   head as the first request (`test_modes.py` asserts it, against a stub provider).
2. **A Just listen reply filtered to nothing was replaced by a canned line.** When
   every sentence in a reply was a question or advice, the filter returned
   "I'm listening. Take your time." and the interface showed it as the model's words.
   One of the six replies above was that line before the change. It now returns
   nothing, which the retry path and the labelled fallback already handle.

`python3 test_modes.py` runs five checks with no key and no model: the first request
carries the rules and the mode cue, the retry carries both plus the strict cue, a
stripped reply is retried rather than replaced, a reply that stays empty is withheld,
and an unholdable mode is reported with `broke_mode` instead of faked.

What this does not prove: eighteen turns on one topic is a small sample, and the
local 4B path is still unmeasured on this machine, so the paragraph above still
stands for that path.

## Just listen was asking questions with the punctuation filed off (29 Dec)

The mode promises to listen without asking anything, and its filter removed
sentences containing a question mark or an advice word. On the hosted model that
was not enough: two of four replies ended with "Tell me more about what led up to
that." or "I'm here to listen if you want to talk." - the same request, written as
a statement.

The filter now also drops sentences that invite the player to keep talking (tell me
more, say more, go on, what happened, how did that feel, do you want to talk, I'm
here to listen, whenever you're ready). Six replies after the change: none of them
invited anything, none came back empty, none fell back to a labelled line.

| Just listen, 6 replies | Before | After |
| --- | ---: | ---: |
| replies that asked for more | 2 of 4 | 0 of 6 |
| replies withheld or empty | 0 | 0 |

While measuring this the panel's own delay was checked too, because the mode
buffers its reply instead of streaming it: time to the first visible text in this
mode is the whole reply, and the whole reply took 0.13-0.16 s against 0.10-0.12 s
to first text in Chat. Buffering costs about 40 ms here, so it is not worth a
riskier streaming filter, and that is why the buffering stays.

## Recall returned nothing at all on the hosted path (29 Dec)

Asking the app about something it had been told is the whole point of the memory
feature, and on the hosted model every one of five such questions came back empty
with the labelled fallback. The reason was not the model: a recall answer was
being held to the Chat contract, which requires a question at the end. "Your dog is
called Biscuit." asks nothing, so it failed the contract, was retried with a cue
that asked for a question, failed again, and was withheld. The memory feature was
silent on the path the launcher uses by default.

Recall now has its own contract: an answer, not a turn - no question, and under
forty words - with its own retry cue that also says what to do when the notes do
not cover the question. Five questions against qwen3.8-27b on Groq:

| Question | Notes | Before | After |
| --- | --- | --- | --- |
| what is my dog called? | dog is called Biscuit | withheld | Your dog is called Biscuit. |
| what is my cat called? | dog is called Biscuit | withheld | I don't know. |
| where do I live? | I live in Alexandria | withheld | You live in Alexandria. |
| what is my car called? | dog is called Biscuit | withheld | I don't know. |
| what is my dog called? | Biscuit, and also Rex | withheld | Your notes list two different names: Biscuit and Rex. |

The two refusals are the ones that matter: asked about a cat and a car it was never
told about, it said it did not know rather than producing a plausible name, and
asked about a fact stored twice with different values it named both instead of
choosing. Three checks in test_modes.py pin this against the stub provider: a
correct recall answer is not retried, an answer that asks a question is retried
with the recall cue, and one that will not answer is withheld and labelled.

What this does not settle: the notes carry no provenance. A fact read out of what
the player typed and a fact the model inferred are the same string by the time they
reach the model, so the app cannot say where a remembered thing came from, and that
is the next thing to fix before recall can be called trustworthy.

## Every kept fact now says where it came from (29 Dec)

The notes were plain strings, so nothing downstream could say whether a fact was
read out of what the player typed or summarised by the model, or when it was noted.
Both kinds were presented the same way, as fact.

`/extract` now returns `facts_meta` alongside `facts`: one `{source, when}` per
fact, `read` for a pattern matched out of the player's own words and `model` for
the model's summary, with the date it was noted. The Memory tab shows that under
each line, and facts stored before this existed read "source not recorded" rather
than being given a source they do not have. The panel's own lede says the list was
not checked against anything else.

Looked at, not assumed: a copy of the page was seeded with three stored facts - one
typed, one read, one with no recorded source - and one suggested note, opened on
the Memory tab in headless Chrome at 900x1100. The three labels render under their
facts without cutting the fact text, and the suggested note carries its own line.
Two layout faults were found that way and fixed: the suggested note's label was
rendering to the left of its text, and a fact with a label beside it was truncated
("I live in Alexanc"). Both now stack under the text.

`test_notes.py` covers the server side: read and model facts keep separate labels,
a duplicate the model repeats is not counted twice, and the three-note cap keeps
its labels aligned.

What this does not do: the date is when the note was taken, not when the thing
happened, and the app still cannot say which conversation a fact came from.

## The model's notes were dead on the hosted path (29 Dec)

`notes()` called `brain()` unconditionally, which needs llama.cpp. On the hosted
path - the one the launcher takes by default - that raised, the exception was
swallowed, and every suggestion a player saw came from the pattern reader while the
model's own notes were unreachable code. The hosted provider now does that job, and
three defects showed up as soon as it did, measured on three real lines:

| Line | Before | After |
| --- | --- | --- |
| "I've been avoiding the dentist for two years..." | same fact twice, reader and model | one fact, the player's words, plus a thread |
| "I hate coriander, it tastes like soap." | an English line, an Arabic note, and a thread called NONE | one fact, English, no thread |
| "my sister Rana is getting married in May..." | nothing (reader missed it) | the model's fact, labelled, plus the suit thread |

The three faults were: the model was never told which language the player was
writing in, so an English line came back as Arabic; `THREAD: NONE` became a thread
called NONE, because the guard compared against lowercase `none` only; and a model
note that restated the reader's note in other words was shown beside it, so one
fact appeared twice. The note merge now keeps one fact per subject in the player's
own words where the reader caught it, and a model note that adds a genuinely new
subject still lands.

`test_notes.py` and `test_modes.py` cover all three: a restatement is dropped, two
different notes are both kept, `none` in any case is not a note, and the extraction
prompt asks for English for an English line and Arabic for an Arabic one.

### Why the stub checks did not catch it

They could not. `test_modes.py` drives `chat()` with a stub that answers whatever
it is told to answer, so the stub's reply passed the Chat contract only because the
test chose a reply with a question mark in it. The real model answers a recall
question with "Your dog is called Biscuit." - a correct answer, and one the
contract rejected. A stub that satisfies a contract the live model cannot satisfy
certifies the wrong thing, and it looks exactly like coverage.

The rule that follows, and it applies to every mode here: a stub test may pin the
plumbing (which prompt is sent, whether a retry happens, what is withheld), but it
never stands in for the contract itself. Each mode's contract needs at least one
measured exchange with the real model, and the numbers belong in this file next to
the contract that produced them.

## Barge-in and dictation, run with a recorded microphone

`test_bargein.py` gives headless Chrome a recorded 16 kHz clip as its microphone (`--use-file-for-fake-audio-capture`) and does what a person does.

- Three sentences were queued for speech (the way a streamed reply arrives) and the first was playing when the microphone was tapped.
- The audio stopped in 0.01 s. Three seconds later nothing had resumed: no new `/speak` call, the mouth stayed at zero, and the queue reported zero, so no sentence behind the interruption came back.
- The interruption became dictation: Whisper transcribed the clip to "My favorite color is green and I live near the ocean." and put it in the composer as a draft. The message did not send itself.
- The next turn spoke from a clean queue.

Two caveats, both about the test rather than the app: Chrome loops the fake capture file, so the three-second recording contains the phrase three times; and the run used the scripted reply path, so the sentences spoken were fed to the speech queue directly rather than arriving from the model.

## Do the three modes change anything? (measured, and the answer is uncomfortable)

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
- Streaming was exercised end to end on that model: the reply arrives as `delta` events, the client paints them with a caret, and the finished turn records tokens, tokens per second and elapsed time (1.1 to 2.6 tok/s on the machine used; the 4B does not fit on this box and was measured on a Tesla T4 instead, below).
- The notebook was exercised with and without the model: `POST /extract` returned `My dog is called Biscuit.`, `I live in Alexandria.` and the open thread `call my sister back about the money | tomorrow`.

## Run on a Kaggle GPU (Tesla T4, 16 GB, 4 CPU cores)

The default model, `Qwen3-4B-Q4_K_M.gguf` (2.5 GB, sha256 matches `assets.json`), n_ctx 4096, all layers offloaded. Model load 3.5 s. Run from `bench/kaggle-4b.ipynb`: https://www.kaggle.com/code/minagayid/companion-4b-bench

| turn | first word | total | tokens | tok/s |
| --- | --- | --- | --- | --- |
| 1 (includes prompt processing) | 16.7 s | 20.3 s | 23 | 1.1 |
| 2 | 2.7 s | 6.6 s | 25 | 3.8 |
| 3 | 2.7 s | 7.2 s | 28 | 3.9 |

The three replies, as produced:

1. "I see you're still holding onto that call. Should we check if she's okay or just let it sit?"
2. "I understand why you might be avoiding it. Let's see if we can find a way to handle that without getting stuck."
3. "I'd say it's okay to take a breath and come back when you're ready. You don't have to face that right now."

The same notebook also ran the model on the kernel's four CPU cores: load 3.7 s, first turn 15.9 s to first word and 19.6 s total (24 tokens, 1.2 tok/s), second turn 1.4 s to first word and 4.0 s total (16 tokens, 4.0 tok/s). The CPU figures are close to the GPU ones because the kernel's GPU step was slow for its own reasons (small batches, a shared T4); they are not a claim that CPU equals GPU.

Three turns is a first read, not a study: it says the 4B holds a thread and does not fall into assistant phrasing the way the 0.6B does, on these prompts. It says nothing about a longer conversation, and nothing about how it behaves on a desktop GPU.

## Not run here

- Qwen3-4B, the default model: it does not fit in this machine's memory, so it was measured on a Kaggle Tesla T4 instead (section above). That gives its speed on a T4 and a three-turn read on quality; it does not say how it behaves on a desktop with 8 GB, or across a long conversation.
- Whisper dictation: not installed, so dictation and `test_local.py` remain unrun. The speech path itself was measured (above).
- The 3D rig: `mpfb.glb` was added to the repository after most of this work, and the browser checks were run both without it (drawn presence, 3D switch hidden) and with it (rig loads, portrait framing, switch between 3D and 2D). The morph-target animation of the rig itself was not re-verified frame by frame here.
- Arabic conversation quality, and the Egyptian Arabic phrasing in the prompt.

## Interpretation

The 0.6B model, on one core, answers in seconds but talks like a small model: it repeats itself, and it slips into assistant phrasing ("let me know if there is anything I can help with") that the prompt explicitly forbids. The repeated-opening guard is unit-tested and did trip during the earlier runs, where the model opened two replies in a row with the same time of day; in the bench above the replies did not begin with a time of day, so it had nothing to remove.

These checks confirm individual behaviours on a small sample. They do not measure overall model accuracy, sociability, latency, suitability for children, crisis response quality or general speech recognition accuracy. The listening filter can miss indirect advice. Note reading is deliberately shallow: it proposes, the player decides, and a wrong proposal costs one click. Openings are written from templates, so they are consistent rather than clever. The mouth follows audio energy and frequency changes, so lip closure may differ from real speech. Characters share a mesh. Some extreme body proportions or camera angles may reveal clothing intersections.

Do not deploy the local server on a public network. A public source repository should include only tracked application files, the vendored renderer with notices, and the optional CC0 avatar. Exclude recordings, settings, browser data, models, caches and virtual environments.

## Ten turns, one conversation, hosted model (29 Dec 2026)

The three-turn read above is a first look. This is the same question asked of a
longer conversation: ten turns in one Chat session against the hosted model
(`qwen/qwen3.8-27b` on Groq, the default hosted path), driven through the real
`chat()` in `serve.py`, with memory passed only on the two recall turns.

The conversation: a night-shift nurse in Cairo, a sister's May wedding in
Alexandria, a dentist put off for two years, a new manager, coriander in small
amounts, a thought about switching to days, a dog at his mother's, then two
questions that need something from eight turns earlier ("what is my sister
called?", "what do I do for work?").

Measured, turn by turn:

- 10 of 10 replies held the shape their mode asked for. Nine were Chat turns and
  were checked against Chat; turn 9 ("what is my sister called?") was composed as
  Recall by `is_recall` and answered "Your sister is called Rana." with no
  question, which is what Recall asks for. Judged flatly against the Chat shape it
  would have read as one failure, so the harness number is 9/10 and the app's own
  number is 10/10.
- 0 repeated sentences across the ten turns, counting any sentence over 12
  characters reused from an earlier reply.
- Latency to a full reply: 144 ms fastest, 404 ms median, 633 ms slowest (Groq
  queue time included; each turn carries the whole conversation so far).
- Both recall questions were answered correctly from the fact passed in, not from
  the transcript: "Your sister is called Rana." and "You work night shifts."

What it found, and what changed because of it:

Turn 2 answered with the model's own reasoning instead of a reply: "The user is a
nurse on night shifts in Cairo. They mention their sister Rana's wedding in May..."
That reply ended in a question, so the Chat contract passed it and it would have
reached the screen. `contract()` now rejects third-person talk about the player
("the user", "the player") in every mode, and the one retry a broken reply gets
now carries the rule it broke: "Talk to the player directly. Never describe them
as 'the user' or 'the player'." Two tests in `test_modes.py` cover it: a leak is
retried and the retry carries the rule, and a leak that survives the retry is
withheld rather than shown.

Not established by this run: whether ten turns is where long conversations start
to drift (it did not drift here), how the local model behaves over the same ten
turns (this ran on the hosted path only), and anything about Arabic over a long
conversation.

## Past three turns: one eleven-turn run, and what it did not settle (30 Dec)

Every measurement above is two or three turns. A companion is used for an evening,
so one conversation was run past that: eleven turns on one topic (a heavy work week,
a report that keeps changing, a sister visiting), driven through the same `chat()`
call the server uses, against the same hosted model.

| Turns | Held the Chat contract | Withheld | Of the withheld, provider failures |
| ---: | ---: | ---: | ---: |
| 11 | 7 | 4 | 3 |

What the seven held turns show: the model kept the thread across the run. Turn 4
answered a turn-2 complaint as continuity ("running on empty after a heavy work
week"), turn 8 picked up the sister from turn 3 without being reminded, and no
reply repeated an earlier question. Latency stayed between 0.19 and 0.99 s.

What the four withheld turns were:

1. **A recall question at turn 6 came back empty.** "What is my dog called?" was
   asked with no saved facts, so it was held to the Chat contract, which requires a
   question, and a one-word answer cannot hold it. With facts in memory the recall
   contract applies instead; the run that would have shown that was the one the
   quota stopped (below). This is the same shape as the recall defect fixed on 29
   Dec, one layer out: a short answer to a question the player asked is not a turn.
2. **Three turns were the provider, not the model.** The free quota answered 429.
   Before this run, the page labelled any failure "scripted reply · the local model
   is not running", which is false on the hosted path and sends the player looking
   for a runtime that was never involved. Provider failures now carry their own
   name (`rate_limited`, `key_rejected`, `unreachable`) and the page says
   "provider rate limited · this is not the character speaking". `test_provider_errors.py`
   drives the real `/chat` path against a stub that answers 429, 401 and 500.

What this does not prove: eleven turns is a longer sample, not a large one, and the
run was cut short by the free quota before the recall-with-memory case was reached.
The 4B local path is still unmeasured on this machine. A quality claim about a
companion is a claim about an evening, and this is one sitting.
