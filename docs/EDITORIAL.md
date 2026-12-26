# Editorial style: the book must be easy to read

_The instructions in this file apply to every chapter, lab, solution and code explanation._

## Voice and reading experience

Write in **clear, natural English**. Sound like a patient, precise engineer explaining a concept to one learner—not an AI assistant, marketing copy or an academic abstract. Be direct, calm, encouraging through clarity, and avoid hype.

- Begin with a concrete problem or a question the learner will answer. Do not open with version tables, long prerequisites or compliance disclaimers.
- Use **one idea per sentence**, usually short paragraphs and informative headings. Prefer active voice and concrete nouns to vague pronouns.
- Introduce one new technical term at a time. Define it immediately, then use it consistently. Never leave acronyms unexplained on first use.
- Prefer a tiny example that runs to a large pasted application. Show the **cause**, output and reasoning; do not simply narrate syntax.
- Describe normal behavior first, then limits and failure modes. Put deep implementation footnotes and version records at the end unless safety demands earlier context.
- Avoid universal absolutes: `always`, `never`, `best`, `production-ready`. Explain conditions and costs.
- Use analogy only when it clarifies something; state where the analogy stops being accurate.
- Explain tradeoffs in ordinary words before introducing metrics, diagrams or APIs.
- Keep code comments for non-obvious intent, not restatement. Do not add filler, invented tests or synthetic performance claims.
- Keep headings small, examples local and scope narrow. A chapter should answer **one primary question**; move an independent concept to the appropriate later chapter.

## Teaching progression

For each new idea use **why → simplest accurate mental model → runnable demonstration → failure or counterexample → practice → reflection**.

Use Diátaxis as a lens, not a folder mandate: a chapter is a guided tutorial supported by short explanations, a practical lab (task), and direct references to official APIs. Keep reference tables and research logs out of the narrative flow.

Do not use jargon in advance. When a chapter refers to future tools (Fastify, cluster, workers, Redis), say what is needed now without teaching the full later topic.

**Scaling instruction:** show the naive but realistic case, measure or observe its problem, introduce one change, and explain what that change does *not* solve. A bigger concurrency number is not by itself a success metric.

## Chapter structure

Each `chapters/NN-short-slug/` directory generally contains:

- `README.md` — learner-facing lesson with objective, motivating example, mental model, incremental explanations, code walk-through, error case, lab entry and a short recap.
- `example.*` — runnable, commented demonstration.
- `lab.md` — goal, starter inputs, limits and explicit pass/fail criteria; do not hide the solution here.
- `solution.md` plus executable files when useful — one justified solution with alternatives and tradeoffs.
- `check.*` — deterministic runnable checker or test instructions with both positive and negative cases where relevant.

The exact files may vary when a real service/test fixture requires a package or Compose file. Avoid empty placeholders and directories for future chapters.

End `README.md` with **Further reading**: a short list of official links that help the learner, then a link to the chapter's file in [docs/verification](verification/README.md). Dates, platforms, commands run and pass counts belong in that file. A lesson describes how the code works now, never how earlier drafts behaved. State a limitation in the lesson only when it affects the learner.

Use a small Mermaid diagram when it explains flow, ordering or states better than prose.

## Readability review before committing

Check all of the following:

1. The first screen says why this matters without asking the student to install unrelated software.
2. The learner knows every new term by the time it appears in an example.
3. A code example is small enough to reason about and has a stated expected behavior.
4. At least one plausible mistake or limitation is explained plainly.
5. The lab can be completed without reading the solution first.
6. The solution teaches the reasoning, not just the final listing.
7. Commands, paths, dependencies and runtime assumptions are reproducible.
8. English is fluent, consistent, readable aloud and free of filler.
9. Runtime behavior, benchmark claims and security-sensitive recommendations have evidence appropriate to the chapter.
10. Tests and source checks are recorded honestly, including blockers.

## Sources for this editorial approach

- Diátaxis tutorials and document types: https://diataxis.fr/tutorials/ and https://diataxis.fr/
- Google Technical Writing One: https://developers.google.com/tech-writing/one/
- Google guidance on short sentences: https://developers.google.com/tech-writing/one/short-sentences
- Google guidance on active voice: https://developers.google.com/tech-writing/one/active-voice

These guide presentation; official Node.js and product documentation remain the authority for technical behavior.
