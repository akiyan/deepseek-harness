---
kind: upgrade-guide
description: Phone and tablet browsers insert a line break on Enter instead of sending by default in the akiyan fork.
---

# Mobile Enter inserts a line break by default

English | [中文](guide.zh.md)

## Change

Plain Enter in the conversation composer used to send on phones and tablets. It now inserts a line break by default. The Send button and desktop Enter still send.

## Migration

1. Use the Send button to send after editing a draft on your phone or tablet.
2. To keep the old behavior, open **Plugins → akiyan built-in plugin settings → Mobile Enter key**, turn on **Send with Enter**, and confirm that pressing Enter on a draft sends it. Repeat in each browser where you want that behavior.
