# Research Observatory data contract

The Research Observatory catalogue links to documents, exports, and API records for each available release. Start with a catalogue entry, select a cohort if needed, and download the raw JSON and matching selection manifest from the workspace. API paths below are relative to the same Observatory site. The Gateway serves three synthetic reference releases.

## Read endpoints

| Resource | Result |
| --- | --- |
| `manifest` | Full release counts, fields, provenance, release fingerprint, selected counts and selection fingerprint. |
| `overview` | Counts, category counts and dated question and response activity for the current selection. |
| `questions` | Paged question items in pinned release order, with `total` and `nextOffset`. |
| `responses` | Paged responses whose source question is in the selection. Supply `questionId` for one conversation. |
| `export` | UTF-8 JSON raw observations for the whole selection, with an attachment filename. |
| `relations` | A point per selected question with UTC time and response count, total recorded associations, and a separate derived overlay for the first 150 selected questions. |
| `study` | A documented follow-up calculation for the current selection, with the fixed release cutoff. `days` is 1–90 and defaults to 7. |

Release IDs are `reference-100-v1`, `reference-1000-v1` and `reference-10000-v1`. Query parameters are `category` (including `Unrecorded`), `from` and `through` (inclusive UTC question dates), `search` (case-insensitive substring of original question or proposed solution), and `solution` (`any`, `present`, `absent`). Responses follow their selected question even if a response falls after the selected question date range. For paged resources, `limit` defaults to 25 and is capped at 500. Use the returned `nextOffset` until it is null. Use the same pinned release and filters for every page, export, and notebook request.

For example, `GET /api/observatory/reference-100-v1/export?from=2024-01-08&through=2024-02-09` returns 71 questions and 238 responses. Its selection SHA-256 is `a10b8139bcbc00f80da326d681840b7020c6dd067d223834f78adb7884788b02`. The selected bytes are UTF-8 JSON with the documented order and no insignificant whitespace. Verify the downloaded bytes against `selectionSha256` in the matching manifest. For a full export, `sha256` and `selectionSha256` agree. Whitespace edits or other serialization changes can change the fingerprint.

The [data dictionary](data-dictionary.md) describes the eleven raw fields. The [reference study](reference-study.md) shows how to reproduce a published selection and test an independent variation.

Unsupported releases or resources return 404, invalid filters or page options return 400, and a release that fails integrity verification is unavailable. The Gateway is read-only. Use pagination for smaller transfers on larger releases. See the [participation and data-use notice](participation-and-data-use.md) for the distinction between browsing contributions and downloading research data.
