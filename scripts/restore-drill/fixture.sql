-- Synthetic fixture only. No passwords, sessions, refresh tokens or invitation secrets.
insert into auth.users(id,email,raw_app_meta_data) values
 ('50000000-0000-0000-0000-000000000001','restore-coach@example.invalid','{}'),
 ('50000000-0000-0000-0000-000000000002','restore-client@example.invalid','{}'),
 ('50000000-0000-0000-0000-000000000003','restore-next@example.invalid','{}'),
 ('50000000-0000-0000-0000-000000000004','restore-other@example.invalid','{}');
insert into gym_api.profiles(id) select id from auth.users;
insert into gym_api.organizations(id,name) values('51000000-0000-0000-0000-000000000001','Gimnasio ficticio del simulacro');
insert into gym_api.coach_memberships(id,organization_id,coach_id) values
 ('52000000-0000-0000-0000-000000000001','51000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001'),
 ('52000000-0000-0000-0000-000000000002','51000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000003');
insert into gym_api.clients(id,profile_id) values
 ('53000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000002'),
 ('53000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000004');
insert into gym_private.coach_client_relationships(id,client_id,coach_membership_id) values
 ('54000000-0000-0000-0000-000000000001','53000000-0000-0000-0000-000000000001','52000000-0000-0000-0000-000000000001');
insert into gym_private.client_authorizations(relationship_id,scope)
 select '54000000-0000-0000-0000-000000000001',scope from unnest(array['client_record_read','measurement_read','planning_read','planning_assign','workout_read','workout_write','workout_correct']) scope;
insert into gym_api.client_details values('53000000-0000-0000-0000-000000000001','Cliente ficticio del simulacro',null);
insert into gym_api.measurements(id,client_id,kind,unit,original_value,measured_on,recorded_by) values
 ('55000000-0000-0000-0000-000000000001','53000000-0000-0000-0000-000000000001','weight','kg',75,'2025-01-01','50000000-0000-0000-0000-000000000002');
insert into gym_api.measurement_revisions(measurement_id,client_id,kind,version,previous_value,new_value,reason,corrected_by) values
 ('55000000-0000-0000-0000-000000000001','53000000-0000-0000-0000-000000000001','weight',1,75,74,'Ajuste ficticio','50000000-0000-0000-0000-000000000002');
-- The all-zero fake hash has no emitted secret or usable invitation link.
insert into gym_private.client_invitations(id,coach_membership_id,email,token_hash,created_at,expires_at) values
 ('57000000-0000-0000-0000-000000000001','52000000-0000-0000-0000-000000000001','restore-invite@example.invalid',repeat('0',64),statement_timestamp(),statement_timestamp()+interval '48 hours');
set role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-0000-0000-000000000001',false);
do $$
declare member uuid:='52000000-0000-0000-0000-000000000001'; exercise uuid; template uuid; session uuid; program uuid; version uuid; assignment uuid; workout uuid; document jsonb; actual jsonb;
begin
 exercise:=gym_api.save_planning_exercise(member,null,null,'Ejercicio ficticio','','Técnica ficticia','','strength',array['reps'],null,false,false);
 document:=jsonb_build_object('schemaVersion',1,'objective','Objetivo ficticio','blocks',jsonb_build_array(jsonb_build_object(
 'kind','standard','name','Bloque ficticio','notes','','rounds',1,'exerciseRest',0,'roundRest',0,'items',jsonb_build_array(jsonb_build_object(
 'exerciseId',exercise,'mode','reps','target',10,'sets',1,'setRest',0,'load',null,'distance',null,'notes','')))));
 template:=gym_api.save_planning_template(member,null,null,'Sesión ficticia',document,true,null);
 select id into session from gym_api.planning_session_versions where template_id=template;
 program:=gym_api.publish_planning_program(member,null,null,'Programa ficticio',3,jsonb_build_array(jsonb_build_object('sessionVersionId',session,'suggestedOn',null)),null);
 select id into version from gym_api.planning_program_versions where program_id=program;
 assignment:=gym_api.assign_planning_program('53000000-0000-0000-0000-000000000001',version,null,null,false);
 workout:=gym_api.start_workout('53000000-0000-0000-0000-000000000001',assignment,1,1,'56000000-0000-0000-0000-000000000001');
 actual:='{"notes":"Nota ficticia","exercises":[{"block":1,"item":1,"skipped":false,"sets":[{"reps":8,"seconds":null,"load":null,"distance":null}]}]}'::jsonb;
 perform gym_api.save_workout_progress(workout,0,actual,true);
 actual:=jsonb_set(actual,'{exercises,0,sets,0,reps}','9');
 perform gym_api.correct_workout(workout,1,actual,'Corrección ficticia');
end $$;
reset role;
-- Admission is a declaration, separate from any authorization to a coach.
set role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-0000-0000-000000000002',false);
select gym_api.declare_adult(true);
reset role;
