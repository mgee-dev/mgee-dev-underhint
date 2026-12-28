# Development checkpoint

Branch `feature/initial-game` targets `main`. Rules, 1,040 validated entries across 17 categories, responsive screens, pairwise encrypted relay, recovery, tests and Pages instructions are implemented. GitHub Pages remains off pending review. See [architecture](docs/architecture.md) and [imports](docs/map.md).

- Native modules, no runtime packages. Host-only state and deadlines, per-seat projections, AES-GCM over independent Piping Server lanes. Private votes, replay checks and same-tab recovery. No host transfer.
- `npm run check` passed with Node 24.22.3, Playwright 1.62.1 and Chromium 156. All 13 Node tests passed. Simulated relay games passed at 3, 6 and 12 seats through typed clues, chat, vote, final guess and rematch. Three-seat run reloaded all tabs. Desktop and narrow phone layouts inspected.
- Public ppng.io smoke test synchronized three Node clients. Two three-seat Chromium typed rounds reached rematch through ppng.io. Chromium used an isolated test profile trusting the environment's existing proxy roots after its default trust store rejected the proxy. Two requests aborted on the final run and play still completed. No general availability claim.
- Remaining verification includes public 6/12-seat games, long interruptions on physical mobile devices, Safari/Firefox, and the post-merge Pages smoke test. Review the custom protocol before relying on it outside trusted groups.
- Graphify MCP reported needs_github, independently of Git push access. Its live graph is unavailable. npm run check refreshes the local import map. Context Mode was absent. No runtime instrumentation.
