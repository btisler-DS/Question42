# Research Observatory data contract

The Research Observatory catalogue links to the public participant collection and three separately identified synthetic reference releases. Use the catalogue to select a cohort and download the raw JSON and matching manifest. API paths below are relative to the same Observatory site.

## Pin the participant collection

Request `/api/observatory/actual/manifest` to discover the current release. The `actual` alias redirects to a pinned ID such as `actual-v1-0` and preserves query parameters. The number is the count of accepted observations in that release. A question and a response each advance it by one. Use the pinned ID in every subsequent request and cite it with the selection and its fingerprint. Earlier releases remain accessible as the collection grows. Release zero contains the empty collection at activation. Earlier test submissions are outside the research collection.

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

Synthetic reference IDs are `reference-100-v1`, `reference-1000-v1` and `reference-10000-v1`. Query parameters are `category` (including `Unrecorded`), `from` and `through` (inclusive UTC question dates), `search` (case-insensitive substring of original question or proposed solution), and `solution` (`any`, `present`, `absent`). Responses follow their selected question even if a response falls after the selected question date range. For paged resources, `limit` defaults to 25 and is capped at 500. Use the returned `nextOffset` until it is null. Use the same pinned release and filters for every page, export, and notebook request.

For example, `GET /api/observatory/reference-100-v1/export?from=2024-01-08&through=2024-02-09` returns 71 questions and 238 responses. Its selection SHA-256 is `a10b8139bcbc00f80da326d681840b7020c6dd067d223834f78adb7884788b02`. The selected bytes are UTF-8 JSON with the documented order and no insignificant whitespace. Verify the downloaded bytes against `selectionSha256` in the matching manifest. For a full export, `sha256` and `selectionSha256` agree. Whitespace edits or other serialization changes can change the fingerprint.

The [data dictionary](data-dictionary.md) describes the eleven raw fields. In Python, check the raw bytes with `hashlib.sha256(data).hexdigest()` before decoding with `json.loads(data)`. Join responses to questions using `sourceQuestionId` and `questionId`. For comparison with external sources, document each source, release, join key, time zone, aggregation interval and missing dates. Store external inputs and analytical results outside the raw artifact. The [reference study](reference-study.md) shows a reproducible analysis and time-aligned external comparison using synthetic data.

Unsupported releases or resources return 404, invalid filters or page options return 400, and a release that fails integrity verification is unavailable. The Gateway is read-only. Use pagination for smaller transfers on larger releases. See the [participation and data-use notice](participation-and-data-use.md) for the distinction between browsing contributions and downloading research data.
