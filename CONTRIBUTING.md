# Contributing

1. Fork, then `npm run setup` and `npm run dev`.
2. Make one change per pull request. For a bug, add a test that fails without your fix (`server/tests/`).
3. Run `npm run check`.
4. Say what changed and how you tested it. Add a screenshot for anything visible, in light and dark.

New settings go in `.env.example` and `server/.env.example`; a test checks they're documented. New routes: run `npm run docs:api`.

Be kind and assume good intent. Maintainers may remove comments that aren't.
