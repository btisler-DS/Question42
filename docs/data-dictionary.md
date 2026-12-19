# Canonical data dictionary

The canonical artifact contains the `questions` and `responses` arrays, in that order. Each question has six fields. Each response has five. Field order in the table is the order used in the raw artifact and fingerprint calculation. The [machine-readable JSON schema](../public/observatory-reference/observation-schema.json) describes the record shape. The release verifier also checks unique IDs and source-question references.

| Record | Field | Meaning |
| --- | --- | --- |
| Question | `questionId` | Stable source identifier. |
| Question | `originalQuestion` | Accepted question text, including punctuation and whitespace. |
| Question | `proposedSolution` | Optional solution as supplied. An empty string denotes no supplied text. |
| Question | `displayName` | Chosen name or nickname, or `Anonymous`. |
| Question | `category` | Deliberately selected category. `null` denotes unrecorded. |
| Question | `submittedAt` | Submission timestamp in ISO 8601 UTC with milliseconds. |
| Response | `responseId` | Stable response identifier. |
| Response | `sourceQuestionId` | ID of the question under which the response was submitted. |
| Response | `responseText` | Accepted response text, which may include a statement, further question or proposed solution. |
| Response | `displayName` | Chosen name or nickname, or `Anonymous`. |
| Response | `submittedAt` | Submission timestamp in ISO 8601 UTC with milliseconds. |

Derived classifications, links and measurements are separate artifacts. The manifest records the source, schema, release and selection references, counts and fingerprints. Only the raw observations belong in the canonical artifact. See [data access and fingerprint verification](observatory-api.md).
