# Video output acceptance

## MEDIA-VIDEO-CAPTIONS-001 — unknown speech receives clip labels instead of its words

`tests/caption-transcription-acceptance.mjs` uploads actual independently decoded speech for two different sentences under unrelated filenames, without the in-app TTS transcript cache or a transcript sidecar. The actual HTTP/owner-RLS SQL path returns “Unrelated clip narration” for both, instead of any expected spoken words. Silence yields no cues, actual cue bounds and saved-state recovery pass, and another owner is refused.

Registered guard: `video:caption-transcription-acceptance`. This external, never-on-install case remains nonzero for the current product output. The existing RP activity checks still prove their narrower speech/silence boundary, without proving transcription.

Done when: both unknown uploaded sentences produce their actual spoken words with bounded cues, silence produces none, saved captions reopen unchanged, owner refusal remains effective, and the ordinary-user native auto-caption/edit/save/reopen/export flow is verified. The native provider path must be tested separately from this source identity/logger fixture.
