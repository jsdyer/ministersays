# What the Minister Was Prepared to Say

<!-- coolcode:guide -->
Try tariffs and trade around March 4, 2025, or enter your own phrases in English or French. Pick a year, month or institution to read the matching notes. Compare the earliest and latest wording side by side, then follow the same English words into Hansard Lines to check what MPs said. A prepared response alone cannot tell you what was said in the House.
<!-- /coolcode:guide -->

Choose a phrase under **Most matching notes** to read the notes for its busiest year or month under the current filters. These shortcuts rank by matching note count, while the adjacent bars show the share of eligible notes. Ties use the earliest period. The existing trend link retains the selected phrase and period.

[Open the live explorer](https://coolcode.ca/ministersays/)

Search the English and French question-period packages that federal institutions prepared for ministers. Filter by publishing institution and year. Open the full published text, including redactions as supplied, and select any two notes to compare their questions, prepared responses, and background.

The [official Question Period Notes catalogue](https://open.canada.ca/data/en/dataset/ecd1a913-47da-47fc-8f96-2432be420986) describes which sitting-day packages are covered. Prepared notes are not a transcript. The published dates and ministry codes are source fields, and the interface preserves missing values.

## Follow the wording

Start with [tariffs and trade](https://coolcode.ca/ministersays/phrases/tariffs/), [housing and homelessness](https://coolcode.ca/ministersays/phrases/housing/) or [logement and itinérance](https://coolcode.ca/ministersays/phrases/logement/). The [directory](https://coolcode.ca/ministersays/phrases/) and the opening table work without JavaScript. All reports and the sitemap rebuild from the same export.

The interactive chart accepts any one or two phrases. Choose the text language, publishing institution and field. A bar shows matching notes divided by all dated notes with searchable text in that selection and period. A note can match both phrases but counts only once per phrase. Even a redaction marker can be searchable. Undated notes and missing translations stay outside that series. Displaying a fallback translation in the reader does not change the denominator. Dates are the published date received. A single early record or incomplete year can produce a misleading percentage, so inspect the totals. Months without eligible notes are omitted.

Matching ignores case, punctuation and accents and requires consecutive whole words within one field. Try singular and plural separately. The before and after groups include all available dates, with the cutoff in the later group. Differences can reflect publication coverage, reused text or redactions. The institution list ranks by the sum of the two counts. A note matching both contributes to each count. The five displayed institutions are shortcuts. The selector includes the full list.

Select a bar to read its notes. The note reader highlights words throughout the published text for context, even outside the counted section. Copy the trend, an individual note or a side-by-side comparison. Shared fragments reopen against the latest edition. A corrected or withdrawn row can invalidate its link. The independent full archive search includes metadata and both languages. Hansard Lines indexes debate interventions with different dates, units and scope. A matching phrase does not identify which briefing an MP used.

To change the published examples, edit `pairs` in `dataset.json`. Each entry contains a unique ASCII slug, two phrases and `en` or `fr`. The first pair supplies the opening table. Edit `cutoff` for the initial split date. Rebuild and run the checks below. Publishing the configuration to main triggers the existing daily build workflow.

## Build and preview

```sh
python3 scripts/build.py
node --test tests/*.test.mjs
python3 -m unittest discover -s tests
# Optional browser check with Python Playwright and Chromium installed
python3 tests/browser.py
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000/. Use a current browser with Web Worker and gzip decompression support. Python 3.10 or later is needed only to build the site. Set `--csv /path/to/qpnotes.csv` to rebuild from a previously downloaded government export. The first visit loads the compressed bilingual search index. Full note text loads when you open a note or a comparison.

GitHub Actions builds and publishes this site on a daily schedule, app changes, and manual workflow runs. The build downloads the official CSV documented in `dataset.json`. Generated browser files live in the Pages artifact. Download or schema failures stop deployment and retain the last successfully published snapshot.

Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada). Publisher: Treasury Board of Canada Secretariat.

<!-- schedule-reliability -->
## Schedule reliability

GitHub Actions schedules refreshes through [pages.yml](.github/workflows/pages.yml). GitHub can disable public schedules after 60 days of inactivity. The weekly [schedule guard](.github/workflows/schedule-guard.yml) asks GitHub to keep the listed workflows and the guard itself enabled. It can restore workflows disabled for inactivity, respects manual disables and never collects data.

The [CoolCode VPS watchdog](https://github.com/jsdyer/jsdyer.github.io/tree/main/services/refresh-watchdog) checks the central registry every five minutes. With GitHub App access, it can request an overdue run through GitHub Actions after a grace period. A dispatch alone does not confirm publication. Compare the [run history](https://github.com/jsdyer/ministersays/actions) with the [published freshness data](https://coolcode.ca/ministersays/data/manifest.json).
<!-- /schedule-reliability -->
