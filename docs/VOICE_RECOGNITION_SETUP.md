# SAINIK OS — Voice Recognition Setup

- **Implementation**: `FieldReportPage.tsx` integrates the browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) supporting English (`en-IN`) and Hinglish/Hindi (`hi-IN`) with an editable transcript and full manual text fallback.
- **Permissions**: Requires microphone permission on HTTPS or `localhost` / `127.0.0.1`. Audio is never uploaded to a third-party server by SAINIK OS code (browser speech engine behavior depends on browser vendor).
- **Fallback**: Unsupported browsers or denied microphone permissions display a non-blocking notice and keep manual text input active.
