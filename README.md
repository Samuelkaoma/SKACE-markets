# SKACE Markets

A Zambia-first marketplace for freelance, trade and field work. It puts trust first:
scores you can explain, scam checks, and money held in escrow until the work is accepted.

People can take quick tasks near them, sell services at a set price, apply for longer jobs, get
paid for problems they prove in software, and talk on a forum with a board for each kind of work.

Payments are simulated. No real money moves.

## Run it

Needs Node 24 or newer (it uses Node's built-in SQLite).

```
npm install
npm run dev
```

Open http://localhost:3000/auth and create an account, or try a demo one. Data is kept in `data/`,
which git ignores. Sign in as the demo admin to reset it.

| Setting | What it does |
| --- | --- |
| `SKACE_DATABASE_PATH` | Uses another database file |
| `SKACE_DEMO=1` | Turns demo mode on in production. It is always on while developing |
| `SKACE_ADMIN_EMAIL`, `SKACE_ADMIN_PASSWORD` | Creates the first admin when demo mode is off. At least 14 characters. If it cannot be made, the server log says why |
| `SKACE_PROXIES` | How many proxies sit in front of the app, 1 by default. The limits on each address need a proxy in front, and the right number here. Too high or too low, and all visitors share one limit |

**Demo mode lets anyone become the admin with one click.** It also adds sample data, practice money
and the reset button. Never turn it on where real people have accounts, and start a live site with a new database, or the
sample jobs stay in it.

**What a live site still needs.** There is no way to add real money yet, so with demo mode off nobody
can pay for work. A forgotten password can only be reset with the recovery code
people make on their account page. There is no reset by email or SMS, and no ID check. A proxy in front must
pass the `Host` header on, or every change is refused as coming from another site.

## Putting it on a server

The `Dockerfile` builds everything, and the app listens on port 3000.

- Mount a named volume at `/data`. Without one, every new version starts with an empty database. A host
  folder only works if it belongs to user 1000.
- Use HTTPS. Without it, browsers drop the sign-in cookie and nobody stays signed in.
- For a demo, set `SKACE_DEMO=1` when the container runs.
- Run one copy only. The database is a file. To back it up, stop the app and copy all of `/data`.

The phone app is in [`mobile`](mobile/README.md). What is finished and what is not is in
[`docs/OBJECTIVES.md`](docs/OBJECTIVES.md).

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
| `lib/server/offer-service.ts` | Services sold at a set price |
| `lib/server/bug-hunt-service.ts` | Bug hunts: the pot, reports, refusals and appeals |
| `lib/server/forum-service.ts` | Boards, topics, replies and thanks |
| `lib/server/moderation-service.ts` | Reports, taking posts down, suspending accounts |
| `lib/server/auth.ts`, `account-service.ts` | Sign-in, sessions, sign-up, profiles |
| `proxy.ts` | Refuses changes sent from other sites and limits which scripts can run |
| `lib/money.ts` | The money type |

## Rules the code must keep

- **Money is whole ngwee.** The API takes kwacha and converts at the edge. The `Ngwee` type
  stops the two being mixed up. Database columns end in `_ngwee`.
- **Escrow settles once.** `LOCKED` goes to `RELEASED` or `DISPUTED`, or to `REFUNDED` when the
  worker hands the job back. `DISPUTED` goes to `RELEASED` or `REFUNDED`, and only when an admin
  resolves the dispute.
- **Money is never created or lost.** Wallets, held escrow and bug hunt pots always add up to the
  same total.
- **A pot is never promised twice.** A report's reward stays set aside until it is settled and the
  time to ask an admin has passed. Closing a hunt stops new reports at once and returns the rest.
- **Reviews cannot be changed.** Database triggers refuse edits and deletes. Each side leaves one
  review per paid job. Only the demo reset clears them.
- **Trust is earned.** The score comes only from the stored metrics. Applying for jobs does not
  raise it, and an unproven dispute does not lower it. Forum thanks
  count once per member, and only from members who have finished paid work.
- **Location is an area, never an address.** Distances run between area centres in a straight
  line, so they are rough. Only the worker who accepts a quick task sees its directions.
- **A quick task is paid for before it starts.** Accepting it and holding the money is one step.
- **Passwords, recovery codes and session tokens are never stored.** Only their hashes are.
- **Refusals are `DomainError`s.** Users see the message. Any other error is a bug and returns
  a plain 500.
