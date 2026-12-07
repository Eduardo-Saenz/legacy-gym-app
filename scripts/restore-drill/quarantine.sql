-- Only executed against the disposable restored database, never the source.
-- Reopening requires fresh relationship verification and new consent.
begin;
update gym_private.client_authorizations set revoked_at=greatest(clock_timestamp(),valid_from)
 where revoked_at is null;
update gym_private.coach_client_relationships set ended_at=greatest(clock_timestamp(),started_at)
 where ended_at is null;
update gym_private.client_invitations set state='revoked',changed_at=clock_timestamp()
 where state='pending';
commit;
