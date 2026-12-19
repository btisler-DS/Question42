# Question42

Question42 is an open observational environment for human inquiry, based on Bruce Tisler's 2002 project. The Exchange records original questions, optional proposed solutions and responses. Contributors may choose a display name or remain anonymous and can deliberately select a category.

The [Research Observatory](https://question42.net/research-observatory) is the entry point for the catalogue, Corpus, Conversation, Temporal, Comparative and optional Relational views. The Open Research Library explains the reference study and supplies a pinned synthetic dataset, manifest and Python notebook. These materials can be used independently of the website.

- [Data access and read-only API](docs/observatory-api.md)
- [Canonical data dictionary](docs/data-dictionary.md) and [JSON schema](public/observatory-reference/observation-schema.json)
- [Reference study artifacts](public/observatory-reference/) and [reproduction instructions](docs/reference-study.md)
- [Participation and research data use](docs/participation-and-data-use.md)
- [Historical Research Explorer source](legacy/)

The catalogue provides pinned releases of eligible participant observations. The [current manifest](https://question42.net/api/observatory/actual/manifest) resolves to the latest pinned release and its fingerprint. Synthetic releases contain constructed observations for testing, demonstration and methods. Derived methods and results are separate from the original records.

## Source and license

The application is provided under [GNU Affero General Public License v3.0 only](LICENSE). The original research material identified in [LICENSES.md](LICENSES.md) is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Participant submissions, display names, private data and other Quantum Inquiry repositories are outside these grants. Dependencies retain their own terms.

The [Question42 source repository](https://github.com/btisler-DS/Question42) provides the application code. Where a deployed build identifies its revision, the website links to that revision. Use Node 22 and the lockfile when building the application. Run `npm ci`, `npm test`, `npm run typecheck`, and `npm run build` to check source changes.
