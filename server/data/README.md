# Yukino Ecomm knowledge sources and evaluation data

The [source registry](../src/kb/sources.ts) lists the Markdown files available for preview and ingestion. Heading paths identify evidence, and the chunker splits tables by row. Keep maintenance notes in this directory, outside `kb/`, to keep them separate from customer-facing answers.

| Source                                         | Type   | What to check                                                       |
| ---------------------------------------------- | ------ | ------------------------------------------------------------------- |
| [Product FAQ](kb/product-faq.md)               | faq    | Keep each question paired with its answer                           |
| [Returns policy](kb/returns-policy.md)         | policy | Check deadlines, eligibility, and responsibility for shipping fees  |
| [After-sales manual](kb/after-sales-manual.md) | manual | Verify procedures, exceptions, and required documents               |
| [Product specifications](kb/product-specs.md)  | spec   | Preserve model numbers, units, table headers, and column separators |
| [Member benefits](kb/member-benefits.md)       | policy | Verify tiers, eligibility thresholds, and benefits                  |
| [Billing and shipping](kb/billing-shipping.md) | policy | Check fees, delivery times, and regional exceptions                 |

## Updating and validating content

1. Run `pnpm kb:preview` to inspect headings, long passages, and tables.
2. Use `pnpm kb:build` for the initial import and `pnpm kb:repatch` for incremental changes. Review any chunks found only in the database. Follow the [knowledge base lifecycle](../README.md#knowledge-base-lifecycle) if a rebuild is necessary.
3. When changing headings, model numbers, or policies, review the corresponding evidence groups in the [RAG evaluation set](../tests/data/eval_rag.jsonl). Run `pnpm eval:check` to validate the references.

The set has 300 questions, with 60 in each category. It covers policy questions, product models, colloquial phrasing, questions requiring multiple pieces of evidence, and questions with no supported answer. You can validate references before vectorization. To assess retrieval, ranking, and generation quality, configure the relevant models and run the [evaluation tasks](../README.md#evaluation-and-tracing).

The [test data directory](../tests/data) also contains extraction, mining, retrieval, feedback processing, and query rewriting samples. JSONL files contain one record per line. JSON files contain arrays. Use de-identified examples and keep generated reports, service logs, and PID files out of version control.
