# DaanSetu

A voice-first web app that helps low-literacy families find and claim government benefits.
One screen, one conversation, no login, no database, nothing stored about the user.

> **All scheme data in this build is placeholder data.** Every entry in `src/rules/rules.json`
> has `verified: false`, and the UI shows the demo banner whenever schemes are on screen.
> A named person must check each entry against the official source before real use.

---

## Run it

```bash
npm install
npm run dev          # http://127.0.0.1:5173
```

Other scripts:

```bash
npm run test         # 85 unit tests: parsers, all rule verdicts, phrase packs, tap-only flow
npm run typecheck    # tsc -b
npm run build        # production bundle in dist/
npm run preview      # serve the built bundle
```

The microphone needs a secure context: `https://` or `localhost` / `127.0.0.1`.
`/diagnostics` tests the microphone, recognition and speech output per language on the device
you are actually holding. Run it on a real Android phone before trusting Odia.

### Demo helpers

- `?debug=1` shows a text box that feeds a typed sentence into **exactly** the same pipeline as a
  speech result. It is both the test harness and the live-demo backup.
- Tap buttons complete the whole scenario with no microphone at all.

---

## What is built

**P0**
- Language picker (Hindi, Odia, English), each button speaking its own greeting to unlock mobile audio.
- Half-duplex voice loop: speak → listen → think → speak. Tap the mic while it speaks to barge in.
- Event capture from free speech, up to four questions chosen from the rules, confirm, results,
  documents, free-service warning, household sweep.
- Deterministic rules engine with ten placeholder schemes and per-condition reasons.
- Documents list with "where to get it", checklist with read-aloud, WhatsApp share and print.
- Rejection fix: seven codes, keyword match, model classification only for the code.
- Tap parity for every question, with escalating help: re-prompt, highlighted taps, then tap-only.
- Error recovery for silence, noise, blocked mic, no microphone, network failure, unsupported
  language, wrong language, out-of-scope input, and a browser with no speech support.
- `/diagnostics` and `?debug=1`.
- Server-side keys only, rate limit 10/min/IP, 4 MB limit, no request bodies in logs.

**P1**
- Helper mode: on-device counter ("Family 1, 2, 3"), CSV export, clear all. No names, no ID numbers.
- Document photo check: on-phone blur, light, glare and framing gate before anything is uploaded;
  strict vision extraction; and plain-code checks (right document, date, seal/signature, expiry,
  name consistency across Hindi/Odia/English spellings, age and district fit). Results are
  green/amber/red and spoken, end with "confirm at the office", and say "looks right" rather than
  "verified". The photo is used once and discarded; ID numbers are never read or returned.
- Noise-level warning before the first listen.

**Not built (P2, by design):** missed-call access, reminders, pre-filled official forms, more states,
more languages, estimated benefit amounts.

---

## Configuration

Copy `.env.example` to `.env`. Every key is server-side; nothing is exposed to the browser.

| Variable | Used by | Notes |
|---|---|---|
| `LLM_API_KEY` | `/api/extract`, `/api/classify-rejection`, `/api/check-document` | Any OpenAI-compatible endpoint |
| `LLM_MODEL` | same | default `gpt-4o-mini`; use a small, fast model |
| `LLM_BASE_URL` | same | default `https://api.openai.com/v1` |
| `SPEECH_PROVIDER` | `/api/asr`, `/api/tts` | `sarvam`, `openai`, `google` or `none` |
| `SPEECH_API_KEY` | same | |
| `SPEECH_BASE_URL` | `openai` speech only | defaults to `LLM_BASE_URL` |
| `ALLOWED_ORIGIN` | all endpoints | set to the deployed origin; empty means same-origin only |

With no keys, the app still runs: extraction falls back to the keyword detector, any browser voice
installed for the language still speaks, and the tap path completes every flow. Only cloud speech
and the model paths return `503`, which the client treats as "this provider is unavailable" and
answers by trying the other provider once, never as a dead end.

For deployed Odia speech output, configure `SPEECH_PROVIDER` and `SPEECH_API_KEY` in the hosting
provider's server-side environment settings. The keyless public preview only supports Hindi and
English; no browser voice is guaranteed to include Odia.

### Voice: what it actually needs

Output tries browser voice for the language, then cloud voice, then text only. Input tries browser
recognition, then cloud recognition, then tap only. Every listen call has a watchdog, so a refused
permission or a silent engine can never leave the screen stuck on "Listening…".

`/diagnostics` reports the truth for the current browser: a **real microphone probe** (it opens the
device and releases it, because the Permissions API can report `denied` in embedded Chromium while
`getUserMedia` still succeeds), whether `SpeechRecognition` exists, the installed voices with their
languages, and whether cloud speech is configured.

With no `SPEECH_API_KEY`, audio still works: `/api/tts` falls back to a keyless public voice for
**Hindi and English** (Odia audio needs Sarvam, OpenAI or Google Cloud keys). Recognition in a normal
Chrome or Edge window needs no key for Hindi and English. Some Electron and headless builds expose
`SpeechRecognition` but never start it; a 3.5s watchdog catches that and moves to the next provider
instead of sitting on "Listening…". A genuinely refused microphone cannot be worked around by code:
allow it in the address bar, or use the buttons, which cover every action.

### Voice commands

Every action is also a spoken instruction, in Hindi, Odia, English or romanised speech:

| Say | Does |
|---|---|
| दोहराओ · ପୁଣି କୁହ · repeat | replay the current prompt |
| पढ़कर सुनाओ · ପଢ଼ି ଶୁଣାଅ · read aloud | read the checklist, or replay the prompt |
| प्रिंट · ପ୍ରିଣ୍ଟ · print | print the checklist |
| भेजो · ପଠାଅ · share | send the checklist to WhatsApp |
| भाषा बदलो · ଭାଷା ବଦଳାଅ · change language | switch language (say the name too, or pick from the menu) |
| फिर से शुरू · ପୁଣି ଆରମ୍ଭ · start again | start a new family |
| मेरा आवेदन रद्द हुआ · ମୋ ଆବେଦନ ରଦ୍ଦ ହେଲା · rejected | open rejection help |
| मुझे नहीं पता · ମୁଁ ଜାଣି ନାହିଁ · I don't know | skip the current question |
| कुछ और · ଆଉ କିଛି · something else | leave the supported paths |
| सहायक · ସହାୟକ · helper | toggle helper mode |
| आवाज़ जाँच · ସ୍ୱର ଯାଞ୍ଚ · voice check | open `/diagnostics` |
| रुको · ଅଟକ · stop | stop speaking and listening |

Commands are matched only on short utterances (ten words or fewer), so a story that happens to
contain "kuch aur" is still treated as speech to understand, not as a command.

Local development mounts the same handlers at `/api/*` through a Vite middleware
(`api/_lib/devMiddleware.ts`), so `npm run dev` exercises the real server code without deploying.

### Endpoints

| Endpoint | In | Out | Timeout |
|---|---|---|---|
| `/api/extract` | text, lang, known | events + facts | 6 s |
| `/api/asr` | audio base64, mimeType, lang | text, confidence, alternatives | 10 s |
| `/api/tts` | text, lang | `audioBase64`, `mimeType` | 8 s |
| `/api/classify-rejection` | text, lang | `{ code }` | 5 s |
| `/api/check-document` | image base64, docType, lang | `{ fields }` — strict, no ID numbers | 12 s |

### Document wallet (on-device only)

After a photo check the person may keep their own copy on the phone. Copies live in
IndexedDB (`daansetu.wallet`), never on a server and never in localStorage:

- the photo is downscaled to a 640 px JPEG before it is stored;
- the record holds only the fields the checker already displayed — `DocFields` has
  no ID-number field, so none can be saved;
- opening the wallet re-runs `checkDocument()` on the saved details with today's
  date, so a stale income or residence certificate turns amber by itself;
- `wallet_*` copy in all four languages always ends at "confirm at the office";
  the screen also states that a paper cannot be confirmed genuine;
- the person can delete one paper or all of them, and the wallet keeps at most 24;
- when a browser blocks IndexedDB the wallet falls back to an in-memory store and
  says plainly that papers cannot be kept.

---

## Privacy

- Facts live in memory and disappear on refresh.
- The only persisted items are the language preference and, in helper mode, the on-device counter.
- Audio goes to the speech provider once for transcription; photos go to the vision model once.
  Neither is written to disk, logged, or kept server-side.
- The app never asks for Aadhaar numbers, OTPs, bank details or money, and says so in the footer.
- Wording is always "may qualify", never "you are eligible" or "you will get".
- It is not an official government service and does not say it is.

---

## Project layout

```
api/                      serverless functions (Vercel) + shared cores
  _lib/handlers.ts        all server logic as plain functions
  _lib/vercel.ts          thin adapter: CORS, method, body, rate limit
  _lib/devMiddleware.ts   local /api mount for `vite dev`
src/
  state/machine.ts        the state machine: states, actions, reducer
  state/session.ts        session shape and selectors
  voice/                  asr.ts, tts.ts, turn.ts, level.ts, config.ts
  understand/             lexicons, parsers, districts, facts, extract
  rules/                  rules.json, documents.json, rejection.json, engine.ts, reasons.ts
  i18n/                   en.json, hi.json, or.json, index.ts
  ui/                     screen components
  utils/                  checklist text, WhatsApp/print/CSV, local storage
```

One `useReducer` state machine drives everything. The reducer is pure and never touches the
microphone; `App.tsx` plays each `prompt` exactly once and feeds results back as actions.

---

## How to extend

**A language.** Add `src/i18n/<code>.json` with the same keys as `en.json` (the test suite fails if
keys or `{slots}` drift), add the code to `LANGUAGES` in `src/i18n/index.ts`, add a column to every
`names` / `summary` / `where_to_apply` in `rules.json`, `documents.json` and `rejection.json`, add the
speech locale in `src/voice/config.ts` and a provider entry in `ASR_PROVIDER_BY_LANG`. No flow code
changes. Odia already goes to the cloud because browser recognition has no `or-IN`.

**A scheme.** Add one object to `schemes` in `src/rules/rules.json`. Conditions name facts from the
fact registry; `soft: true` never blocks, it adds a "you will need…" note. Only the first three
results are spoken, with "see more" for the rest.

**A fact.** Add a row to `FACT_REGISTRY` in `src/understand/facts.ts`, one question key per language,
a parser branch if it is not number/district/boolean, and use it in a rule. The conversation asks for
it automatically, at most four questions deep.

**A rejection code.** Add the entry to `src/rules/rejection.json`, add the code to
`REJECTION_CODES` and a tap label key in every phrase pack. The model only ever returns a code —
the explanation is always reviewed text.

---

## Deployment

Vercel is configured (`vercel.json`): functions under `/api`, static build in `dist`, SPA rewrites for
`/diagnostics`. Netlify works too with a redirect from `/*` to `/index.html` (200) and the functions
ported to Netlify's handler signature.

Before a public launch:

1. HTTPS on the real URL, microphone tested on a mid-range Android phone.
2. `ALLOWED_ORIGIN` set; search the built bundle for any key (there must be none).
3. `/diagnostics` passing per language, or the failing language documented and hidden.
4. Hindi and Odia strings reviewed by native speakers.
5. Every scheme verified, `verified: true`, `last_verified` and `source_url` filled in.
6. The CSC locator URL (`src/utils/share.ts`) re-checked.
7. Rate limit and body-size limit still active behind any proxy.

---

## Known limits

- **Odia speech is the biggest unknown.** The code routes Odia to the cloud provider and falls back
  to Hindi plus taps, but whether a given provider transcribes coastal, Ganjam or Sambalpur Odia well
  has to be measured on a device. Do that before promising a live Odia demo.
- **All scheme and document data is placeholder.** Conditions, documents and where-to-apply are
  illustrative.
- **Hindi and Odia copy is draft.** It needs a native review pass before any public use.
- **Browser recognition quality varies** by phone, network and accent; that is why alternatives,
  fuzzy matching, read-back and tap parity exist.
- **No estimated benefit amounts**, because no amounts are verified.
- **Nothing is submitted.** DaanSetu prepares a claim; a person or a CSC still files it.

### Deliberate choices worth knowing

- Smooth-scroll hijacking was not used: it fights screen readers and the browser's own scrolling.
- Romanised Hindi/Odia ("meri beti class 8 mein hai") does **not** trigger the language-switch offer,
  because that is normal Hinglish, not a wrong language. The script check offers a switch only
  between Devanagari and Odia (and into English when English letters dominate).
- Pre-rendered clips (`public/audio/{lang}/{key}.mp3`) are supported by the speaker chain but none are
  shipped; the fixed phrases are still generated by the browser or cloud voice.
- The question order follows the fact registry, so a girl-scholarship conversation asks district
  before the daughter's class. That is the spec's rule ("registry order"), not an oversight.
