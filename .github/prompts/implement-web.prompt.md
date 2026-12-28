---
name: implement-web
description: Implement a LEX web feature in the correct UmiJS application with typed requests and focused validation.
argument-hint: app, page or feature, backend contract, and user-visible behavior
agent: LEX Implementer
---

Implement the requested feature in `lex-client`, `lex-crm-manager`, or `lex-agent-client`.

Read the target package scripts, request wrapper, route/access configuration, service modules, and a nearby page first. Preserve existing UmiJS, React, Pro Components, MobX, ahooks, i18n, permissions, export, and error-handling patterns. Keep amounts and large identifiers precise. Add focused tests when the app has an appropriate test seam.

Run the narrowest relevant `pnpm` lint, typecheck, test, or build command. Report changed files and validation results. Do not commit or push.
