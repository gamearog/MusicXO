# Third-Party Notices & Attributions

See the licenses directory for runtime dependency texts, including Lucide icons and Apache 2.0. Electron and Chromium notices accompany the application. Provider content has separate terms. This inventory is under review.

---

## YouLy+ (`ibratabian17/YouLyPlus`)

Portions of MusicXO's TTML/KPoe parsing, Unison/Lyrics+ fallback integration, and Devanagari romanisation logic are adapted from **YouLy+**:

- Repository: <https://github.com/ibratabian17/YouLyPlus>
- License: **Apache License, Version 2.0**
- Files containing adapted/derived logic:
  - `src/services/lyrics/ttmlParser.ts` (adapted from `src/lib/parser.js` and `src/background/utils/dataParser.js`)
  - `src/services/lyrics/youlyPlusProvider.ts` (endpoint integration patterns from `src/background/services/kpoeService.js` and `src/background/services/unisonService.js`)
  - `src/services/lyrics/romanizer/devanagariRomanizer.ts` (adapted and extended from `src/background/services/romanization/devanagariRomanizer.js`)

```text
Licensed under the Apache License, Version 2.0 (the "License");
you may not use these files except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
```

---

## Lyrics Data Providers

- **LRCLIB** (<https://lrclib.net/>): Primary crowdsourced synced & plain lyrics provider.
- **Lyrics+ (KPoe API)** (<https://github.com/ibratabian17/lyricsplus>): Fallback word/line-synced lyrics provider queried cleanly without Musixmatch endpoints.
- **Unison / Better Lyrics** (<https://unison.betterlyrics.org/>): Community word/line-synced fallback lyrics provider.
- **Lyrics.ovh** (<https://lyrics.ovh/>): Plain unsynchronized fallback provider.


## Windows volume helper

The SHA-256 of the saved volume.exe matches impl/windows/adjust_get_current_system_volume_vista_plus.exe from [loudness 0.4.2](https://www.npmjs.com/package/loudness/v/0.4.2). The package licence is reproduced in licenses/loudness-MIT.txt. The executable's original provenance and permission for standalone redistribution require separate confirmation.
