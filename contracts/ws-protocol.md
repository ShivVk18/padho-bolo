# Real-time reading protocol — `WS /api/ws/read` (v3, owned by LEAD)

TypeScript mirror: `WsClientMessage`, `WsServerMessage` and `WsErrorCode` in `contracts/types.ts`.

## Design: hybrid
- **Live layer** (while reading): every `LIVE_INTERVAL_SEC` (1.5 s), the last `LIVE_WINDOW_SEC` (6 s) of audio is transcribed with the live model for the passage language (`LIVE_WHISPER_MODEL_HI`, default `small` = reuses the main model, for Hindi; `LIVE_WHISPER_MODEL`, default `base`, for English — `base` writes Hindi in Latin/Urdu script, so it can't drive Devanagari highlighting; int8, beam_size=1, vad_filter=True, word_timestamps=True, language fixed to the passage language, **never** an initial_prompt or hotwords). The result is only for highlighting and "where am I". **It is never the score.**
- **Final layer** (after stop): the whole buffer is transcribed with the main `WHISPER_MODEL` (beam_size=5, same settings as `POST /api/assess`), then `app.attempt_service.finalize_attempt(...)` runs (deterministic scoring, save, level, feedback).
- Audio stays **in memory only** (a `bytearray` of PCM16). It is cleared after the final pass, on cancel, on error and on disconnect. It is never written to disk. Whisper accepts a float32 numpy array directly.

## URL
`ws(s)://<host>/api/ws/read?child_id=<int>&passage_id=<int>`

Frontend URL building: if `API_BASE` is absolute (`http(s)://…`), swap the scheme to `ws(s)`. If it is relative (`/api`), use `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${API_BASE}`. With `NEXT_PUBLIC_API_URL=/`, the Next.js `/api/:path*` rewrite to `BACKEND_URL` (dev server, `next start` and the standalone `server.js`) forwards `/api/ws/` including the WebSocket upgrade.

## Messages
Text frames are JSON. Binary frames are audio.

### client → server
| message | when |
| --- | --- |
| `{"type":"start","child_id":1,"passage_id":4,"sample_rate":16000,"session_id":"<uuid>","client_attempt_id":"<uuid>"}` | First message, within 10 s of opening. `session_id` and `client_attempt_id` are optional; the server makes a `session_id` if none is given. `sample_rate` must be 16000. |
| binary: raw little-endian **PCM16 mono 16 kHz** | Only after `ready`. Recommended frame size is 4000 samples = 8000 bytes = 250 ms. Any even byte length is accepted. Odd length → `bad_message`. |
| `{"type":"stop"}` | The child pressed "रुकें". |
| `{"type":"cancel"}` | The parent confirmed "पढ़ना रोकें?". The server discards everything, saves nothing, and closes with 1000. |

### server → client
| message | meaning |
| --- | --- |
| `{"type":"ready","session_id":"…","max_audio_sec":90,"live":true}` | Start streaming. `live:false` means the live model is unavailable: no partials will come, but the final result still works. |
| `{"type":"partial","words":[{"index":0,"status":"correct"},…],"current_index":3,"elapsed_sec":4.5}` | One entry per expected token (`app.scoring.tokenise(passage.text)`), index-aligned, statuses `correct` / `wrong` / `pending`. `current_index` = furthest matched position (the word the child should read next). **It never moves backwards by more than 2.** Sent at most once per live tick, and only when something changed. |
| `{"type":"stopping","reason":"user"|"silence"|"max_duration"}` | The final pass has begun. Sent in reply to `stop`, after 4 s of silence once speech has started (`SILENCE_STOP_SEC`), or at `MAX_AUDIO_SEC` (90 s). The client should switch to the checking screen. Audio sent after this is ignored. |
| `{"type":"final","result":AssessResult}` | Same shape as `POST /api/assess` (with `source:"live"`). The attempt is already saved. The server then closes with 1000. |
| `{"type":"error","code":…, "message_hi":…, "message_en":…}` | Followed by a close. See the table below. |

### error codes
| code | close code | when |
| --- | --- | --- |
| `auth_required` | 1008 | v4: missing / unknown / expired `token` in the `start` message. |
| `BUSY` | 1013 | `MAX_LIVE_SESSIONS` (3) sessions are already open. Hindi: "अभी बहुत बच्चे पढ़ रहे हैं। थोड़ी देर में फिर कोशिश कीजिए।" |
| `child_not_found` / `passage_not_found` | 1008 | Bad ids (checked on `start`). |
| `bad_message` | 1008 | Invalid JSON, unknown type, audio before `ready`, odd-length frame, `start` timeout, or sample rate ≠ 16000. |
| `asr_loading` / `asr_error` | 1013 / 1011 | The main Whisper model is not ready (checked on `start`). |
| `idle_timeout` | 1000 | No frame or message for `WS_IDLE_TIMEOUT_SEC` (30 s). |
| `internal_error` | 1011 | Anything else. |

## Rules
- **Disconnect before `final`** → discard the buffer. **No attempt is saved** (the save happens only if the socket is still open when the final pass finishes, right before `final` is sent).
- Live ticks run in a thread pool. If the previous tick is still running, **skip** this tick; never queue up.
- Empty final transcript → `final` with every word `skipped` and cwpm 0 (same as `POST /api/assess`).
- `ASR_MOCK=1`: the live tick returns `asr.mock_words(passage.text, buffered_sec, mode="live")` (2.5 words/s, a prefix of the passage). The final pass returns `mode="final"`. See `contracts/api.md`.

## Client fallbacks (in order)
1. **WebSocket fails** (cannot connect, or an error before `ready` other than BUSY/asr_loading, or the socket drops mid-reading): keep recording with MediaRecorder, then `POST /api/assess` with the same `client_attempt_id`. No live highlighting; show a small note.
2. **Backend offline**: browser Web Speech (`hi-IN` / `en-IN`). Interim results drive the live highlighting via the same reducer, then client-side scoring + template feedback. The attempt is stored in IndexedDB and synced later with `POST /api/attempts/import` (idempotent on `client_attempt_id`).
3. **`?demo=1`**: scripted highlighting plus the bundled demo result. No network.
