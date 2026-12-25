# Project status

## Current request
- Add the AI Gateway question-and-answer guide beside the explorer.
- Verify real file/line references, unsupported answers, error recovery and desktop/mobile use.

## Implemented
- Price-time-priority matching, full account reservations, settlement and cancellation.
- Separate browser simulator with order, trade, account and journal views.
- Runnable local memory-only and PostgreSQL-backed Java modes.
- Atomic balanced journal and account transactions, idempotent trade events and reconciliation.
- Java, real PostgreSQL, Python and TypeScript tests.
- Seeded performance experiments with recorded results and honest durability caveats.
- Setup and reproduction documentation.

## Out of scope for this portfolio version
- Durable order-book recovery, synchronous acknowledgement or write-ahead logging.
- Multi-client reactor, distributed execution, multi-asset support.
- Authentication, real funds, external balance writers or hosted Java service.

These would change the architecture substantially. Prioritize a reliable, explainable demo over additional infrastructure.
