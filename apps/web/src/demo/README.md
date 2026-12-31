# demo

The public demo page. Made-up data only, every case marked "Simulated". **Owner:** Muhammad ([@Muhamadmust](https://github.com/Muhamadmust)).

## Wire it in `App.tsx`

Check `#/demo` and `#/demo/:id` **before** the login gate so visitors can open the demo without signing in:

```tsx
<DemoPage initialCaseId={route.id} now={now} />
```

The page reads `GET /api/demo/cases` and `GET /api/demo/cases/:id`, adds the built-in `CH-0004` (`cbn_ready`) walkthrough case without duplicating it, and reuses `CbnFileDocument` from `../cbn-file/`.
