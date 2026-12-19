# Reproduce the reference study

The study asks whether questions with a proposed solution receive earlier or more frequent responses in the synthetic reference release. It compares the groups using the same seven-day follow-up window, counting a question only when its full window ends by the pinned release cutoff.

1. Use the Open Research Library's study-cohort link, which selects synthetic release `reference-100-v1` and questions recorded January 8 through February 9, 2024 UTC.
2. Download the [Python notebook](../public/observatory-reference/response-follow-up.ipynb), [full reference dataset](../public/observatory-reference/reference-100-v1.json), and [pinned manifest](../public/observatory-reference/reference-100-v1-manifest.json) into the same folder. Run the notebook with Python 3.10 or later. It uses the standard library.
3. Compare the cohort JSON and selection manifest from the Observatory. The notebook verifies the full source and selection fingerprints, then recomputes the study. Optional API comparison uses `QUESTION42_GATEWAY` set to the origin of the Observatory serving the same pinned release. The origin is the scheme and host from your Observatory address.
4. Copy the notebook and permitted synthetic artifacts into your own branch, fork, or repository and change the follow-up window. Keep the original files pinned and store your transformations and results separately. Cite the release, selection, method revision, and change you made.

This reference demonstrates a reproducible workflow on constructed observations. The notebook's external comparison uses a separately identified illustrative series, with explicit time alignment and missing days. See the [API contract](observatory-api.md) and [participation and data-use notice](participation-and-data-use.md).
