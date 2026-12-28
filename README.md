# SKACE Markets

A Zambia-first marketplace for freelance, trade and field work. It puts trust first:
scores you can explain, scam checks, and money held in escrow until the work is accepted.

This is a demo. Payments are simulated and the accounts are made up.

## Run it

Needs Node 24 or newer (it uses Node's built-in SQLite).

```
npm install
npm run dev
```

Open http://localhost:3000/auth and pick an account. Data is kept in `data/`, which git ignores.
Sign in as the admin to reset it. Set `SKACE_DATABASE_PATH` to use another file.

## Checks

```
npm run typecheck
npm test
npm run build
```

## How it fits together

| Folder | Job |
| --- | --- |
| `app/api` | Validate the input and call one service function. Routes that change data check the session first |
| `lib/server/marketplace-service.ts` | All business rules, each inside one transaction |
| `lib/server/marketplace-*-repository.ts` | SQL only |
| `lib/server/db` | Schema, demo data, upgrade of older databases |
| `lib/ai` | Trust score, job matching and scam rules (plain rules, not a model). The scam rules catch common wording, not every trick |
| `lib/matching` | Places, services and the closest-worker rules |
| `lib/server/quick-task-service.ts` | Quick task rules. Money still goes through the marketplace service |
| `lib/money.ts` | The money type |

## Rules the code must keep

- **Money is whole ngwee.** The API takes kwacha and converts at the edge. The `Ngwee` type
  stops the two being mixed up. Database columns end in `_ngwee`.
- **Escrow settles once.** `LOCKED` goes to `RELEASED` or `DISPUTED`. `DISPUTED` goes to
  `RELEASED` or `REFUNDED`, and only when an admin resolves the dispute.
- **Money is never created or lost.** Wallets plus held escrow always add up to the same total.
- **Trust is earned.** The score comes only from the stored metrics. Applying for jobs does not
  raise it, and an unproven dispute does not lower it.
- **Location is an area, never an address.** Distances run between area centres in a straight
  line, so they are rough. Only the worker who accepts a quick task sees its directions.
- **A quick task is paid for before it starts.** Accepting it and holding the money is one step.
- **Refusals are `DomainError`s.** Users see the message. Any other error is a bug and returns
  a plain 500.
