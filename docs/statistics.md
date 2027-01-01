# Statistics

## Measurement rules
*Collect lightweight local facts from the first real turn without inference.*

The broker stores a profile-scoped, append-only stream of sanitized measurements. Each row has schema, source, stable receipt/event identity, scope, session, operation, attempt, route, UTC time, category, metric, value, unit, quality, counter interval and optional price version. Derive categories from typed call sites — conversation, voice, maintenance, project worker or unknown. Keep prompts, reasoning, files, raw audio, secrets and account identifiers out. Analytics deletion is separate from pending dispatch safety records.

| Quantity | Calculation and limits |
|---|---|
| Active context | Last relevant request or owner occupancy and same-route window. Show used, capacity, remaining and time. Mark configured, estimated or missing capacity. Clamp negative remaining to zero and flag mismatches. Rebase after compaction. |
| Consumption | Sum distinct request receipts. Count cached input once when included, otherwise add disjoint fields. Count output once including reasoning subsets. Report cached and audio units separately. Never add cumulative snapshots and deltas together. |
| Allowance | Show reported account window, reset time, scope and freshness only from authorized provider or harness data. Unavailable differs from zero. Shared usage cannot be attributed wholesale to Atrium. |
| Spend | Prefer settled receipts in original currency. Label versioned unit-price × observed quantity estimates separately. No dollar conversion of subscription tokens. Distinguish organization grants, purchased balance and charge. [Administrative APIs](https://developers.openai.com/api/docs/guides/admin-apis) require separate privileges. Prefer a dashboard link over collecting an administrator key. |
| Reliability | Count distinct settled attempts by success, failure and cancellation. Show unknown and running separately. Group by typed error, tool and route. Show p50/p95 and sample size for admission, first token, first audible response, completion, reconnect and wake. Use a monotonic clock per process. |

Dedupe receipts by issuer, scoped request, attempt, metric and range. Replace overlapping cumulative readings with the latest consistent one. Quarantine counter resets until reconciled. Preserve corrections and coverage. Join child cost to its parent once, never add both parent rollup and children. For example, 100 input including 40 cached plus 30 output including 5 reasoning is 130 tokens. Two copies of that receipt still total 130. Unobservable external use stays unknown.

### Terminal receipt attribution

The native journal accepts an optional `usage.attribution_v1` on a verified terminal admission. This is an Atrium integration contract for worker and voice adapters. Ordinary Hermes receipts still contribute their own counters. No attribution is inferred from message content, microphone duration or an account-wide total.

The adapter sets `parent` to `inclusive` when the turn already includes child tokens or `exclusive` when it reports only its own tokens. Each item in `workers` or `voice` identifies an opaque `request`, numeric `attempt`, positive cumulative `end` and input/output token counters. The start is always zero. The parent admission supplies the scope. Only the request digest is retained. The highest consistent endpoint per attempt contributes once. Conflicts, resets and incomplete readings lower coverage. Unrecognized interval shapes cannot inflate totals.

Statistics and daily activity include disjoint child counters. Context and model rows retain the original turn measurements because a child can run on a different model. Clearing usage removes the measurements for all three categories together and preserves the dispatch journal.

## Views and access
*People and the assistant query the same scoped aggregates.*

Dedicated Statistics opens from navigation or an authorized request. Filter time range, zone, profile, provider/model, session, task, category and evidence quality. Show units, denominator, source, gaps and updated time. Keep date boundaries half-open and apply the chosen time zone before grouping.

- **Usage** shows model selection frequency, unique sessions, request categories, token trends and separate context snapshots.
- **Costs and limits** shows API spend and credits, provider allowance, voice duration, maintenance and delegated contributions with coverage. Read [cloud voice limits](voice.md#spend-boundary) from the broker. Show daily and monthly remaining amounts, warning status, reset times and cutoff reasons. Separate settled charges, estimates and open reservations without adding overlapping amounts. Keep local CPU, RAM, GPU and inference time in native units.
- **Reliability** shows latencies, outcomes, errors and recovery trends. Provide a same-data table and inspectable receipt breakdown.

Batch writes, increment rollups, reconcile on completion or explicit refresh and mark dropped measurements. No polling loop for hidden dashboards. Lazy-load [Chart.js](https://www.chartjs.org/docs/latest/general/performance.html) for larger series with decimation and motion disabled when appropriate. Supply an [accessible alternative](https://www.chartjs.org/docs/latest/general/accessibility.html) and use small native HTML or SVG indicators for single values.

Bound `stats.query` to allowed filters, aggregate fields, time span and result size. Reuse it for canvas charts. Opening, filtering, collecting and classifying cause zero inference. Only an explicit analysis request can send approved aggregates to the chosen model. Offer local retention controls, scoped export and deletion with rollup rebuild. Keep minimal dispatch recovery keys and only the budget counters and unsettled reservations still needed for enforcement. Clearing analytics cannot replenish an allowance or expose another profile's activity.

### Using a scoped chart

Choose **Statistics**, then a configured provider, model, outcome, inclusive UTC dates and chart metric. The chart and metric CSV use the selected routes and show coverage per day. The overview includes disjoint child activity, while the model chart uses the original conversation receipts. A date without a receipt is a gap. The latest 366 observed days fit in the chart. Narrow the date range to at most 366 calendar days before pinning or exporting a metric.

**Pin chart** places one local snapshot on the canvas. A client with layout access can see its geometry. Only **Share chart with client** lets it read the displayed aggregate through `stats.query` using the active profile, version 1, epoch and chart ID. It cannot change filters or request raw receipts. Hiding or minimizing the chart ends sharing. Revoking layout access or replacing the chart also ends sharing. Reopening the window cannot recover chart data.

**Clear filtered usage** removes matching conversation measurements, their child attribution and optional signals together after confirmation. The chart closes on a usage refresh. Other profiles and unmatched receipts remain intact. This action never changes the dispatch journal or broker limits. Live voice budgets remain unavailable pending broker enforcement.

### Optional terminal measurements

An authenticated terminal receipt can supply `usage.analytics_v1`. Every measurement uses a nonnegative integer in its named unit. Missing or invalid fields remain unknown. Records stay in the local operation journal. No collection task contacts an external provider.

| Fields | Interpretation |
|---|---|
| `cpu_ms`, `gpu_ms`, `inference_ms`, `peak_ram_mib` | Sum elapsed counters separately and take the maximum observed memory. |
| `estimate_microusd`, `price_version` | Accept a reported estimate in millionths of USD on local routes only with a bounded price version. Subscription tokens never generate a price. |
| `settled_microusd` | Sum only reported settled charges, separately from estimates. |
| `allowance_tokens`, `reset_utc` | Display the latest reported account allowance and reset in Unix seconds for one configured route. Never sum allowances. A reported zero remains zero. |
