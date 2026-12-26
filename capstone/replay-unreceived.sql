-- Run on the isolated restore target after verifying the destination queue is empty.
-- Choose one reviewed event and leave delivered events alone.
UPDATE support_desk.outbox AS event
SET published_at = NULL, attempts = 0, next_attempt_at = now(),
    claim_token = NULL, claim_until = NULL
WHERE event.event_id = :'replay_event' AND event.published_at IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM support_desk.delivery_receipts AS receipt WHERE receipt.event_id = event.event_id
  )
RETURNING event.event_id;
