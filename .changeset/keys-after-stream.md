---
'@localix-ai/flowdown': patch
---

The terminal's keys reach a reply that streamed in. A frame with no controls yet (the start of a
stream) put the keyboard on none, and it stayed there once the reply's controls came, so Tab,
Space and the arrows did nothing until the host put the focus back itself.
