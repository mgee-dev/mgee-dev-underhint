# Underhint
- Ship browser ES modules and relative assets from the repository root. Keep tooling out of the runtime. Check licenses and provenance before adding dependencies.
- Keep transitions and deadlines in game/, transport and recovery in net/, rendering in ui/. The host owns the room. Only send allowlisted per-seat views. Treat all inputs as hostile, escape text, bound queues and preserve authenticated sequence numbers across reload.
- Run npm run map after structural edits and npm run check before review (Node 22+, Chromium, Playwright, Python 3). Inspect docs/map.md first. With a connected Graphify repository, request index_repository after meaningful commits, check graph_stats and use graphify_impact before cross-module changes.
- Update CHECKPOINT.md with evidence and remaining gaps. Separate real relay evidence from simulations. Never commit checkpoints containing session data.
