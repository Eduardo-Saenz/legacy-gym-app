begin;
-- History follows the client. A new coach needs fresh consent on the new relationship.
alter policy planning_assignment_read on gym_api.planning_assignments
using (gym_private.owns_client(client_id) or gym_private.has_client_scope(client_id,'planning_read'));
commit;
