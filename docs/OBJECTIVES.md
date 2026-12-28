# Where the project stands against its proposal

Written on 28 December 2026. "Met" means it is built and has tests. "Partly met" says what is missing.
Nothing here has been measured with real users yet.

| Objective | Status | What is built | What is missing |
| --- | --- | --- | --- |
| A secure web marketplace | Met | Sign-in, jobs, held money, disputes, reviews. Access, races and money totals are tested | Real payments and identity checks need outside providers |
| Scam detection with supervised learning | **Not met** | Fixed phrase rules in `lib/ai/scamDetector.ts` | Labelled data, a trained model, and precision, recall, F1 and ROC results |
| Predictive credibility score | Partly met | A score from finished work, reviews, response time, reports and forum thanks | It follows fixed rules. Nothing shows that it predicts behaviour |
| Anomaly detection | **Not met** | An API route that applies fixed limits to a list the caller sends | Nothing feeds it real activity. Isolation Forest is not built |
| Job recommendation | Partly met | Jobs are ranked by fixed rules on skills, certificates, tools and place | No learning from behaviour, and no measure of how good the order is |
| Location matching | Met | Closest free workers and tasks first, by area | Distances are straight lines between area centres |
| Peer skill validation | Partly met | Forum thanks and reviews count towards trust | Nobody can confirm one named skill |
| Admin dashboard with analytics | Partly met | Disputes, reports, suspensions and a log of admin actions | Some charts show sample data |
| Scale, security, performance | Partly met | Security rules are tested | No load test. The database is one file on one server |

## Changes from the proposal

| Proposed | Built | Why |
| --- | --- | --- |
| PostgreSQL | SQLite | One server is enough for a demo. Moving is needed before running more than one copy |
| JWT | Sessions stored on the server | A session can be ended at once, for example when an account is suspended |
| Python services | Rules in TypeScript | No model has been trained yet |
| Website only | Website and a phone app | Many workers only have a phone |

## What to do next, in order

1. Collect and label job posts. Record where each came from and who labelled it.
2. Train Logistic Regression, Random Forest and SVM on TF-IDF. Keep a test set apart, and compare all
   three with today's phrase rules. A model that does not beat the rules should be reported as such.
3. Test with real users, and time the main pages under load.
4. Replace the sample charts with real figures, or remove them.

## Use of AI

AI tools helped write and review this code. Say so in the report, in the way the university asks.
