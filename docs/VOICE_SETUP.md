# Voice capability and setup

The current Voice page is a browser push-to-talk interface, not a permanent assistant daemon. The user taps Start Listening, grants the browser microphone permission, speaks once, and the browser Web Speech API returns a transcript. The transcript is sent to the same authenticated chat endpoint. Browser `speechSynthesis` can read the last successful assistant response aloud. The JARVIS app does not retain or send raw microphone audio to its own server; the browser's speech implementation may process audio with the browser vendor's service, so review the browser's privacy behavior. The JARVIS server receives final transcript text only.

- Tested in this workspace: code compilation and production build only. No physical microphone/browser/device test was available.
- Chrome/Chromium browsers may expose Web Speech recognition. Recognition language/accuracy and service implementation vary by browser and locale; Hindi (`hi-IN`) and English (`en-IN`/`en-US`) options are requests, not an accuracy guarantee.
- Unsupported browsers get a clear fallback to typed chat. Speech synthesis uses the browser's installed voices and may not have Hindi audio.
- No wake-word, voice activity detection, sherpa-onnx, openWakeWord, Whisper, Piper, or background voice service is installed. There is no continuous recording.

For production Android voice, evaluate an Android foreground companion with visible notification and explicit permission, then benchmark sherpa-onnx on the actual phones. Verify Hindi/English models and model-specific licenses. Do not assume faster-whisper or local LLM inference fits a low-memory phone. Keep push-to-talk as the recovery path; do not elevate hidden/background microphone privileges.
