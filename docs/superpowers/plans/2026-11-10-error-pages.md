# Error pages implementation plan

Goal: approved Persian RTL 403/404/500/503 pages with property illustration, home and retry actions.
Architecture: standalone Django template rendered without request context processors or DB; reuse for HTML error responses while preserving status and existing privacy headers. React fallback for render crashes and unknown app paths. No browser, new dependency, DB changes, or private-entry bypass.

- [x] Add server error renderer, handlers, standalone template and HTML response middleware integration; verify with DB-free tests including private gate and API preservation.
- [x] Add React error fallback and unknown-route handling; run focused tests and production build.
- [x] Record design, exact changed paths and generated build inventory in developer handoff.

Review focus: 503 without DB, private 404 stays private, API bodies unchanged, reload only via explicit user action, production handlers preserve HTTP codes. Upstream proxy failures need deployment configuration and cannot be intercepted by Django.

Ruling: prepare standalone proxy fallback HTML and an unapplied Nginx example too, because a stopped application cannot render its own 503 page. Preserve API upstream payloads by leaving interception off.
