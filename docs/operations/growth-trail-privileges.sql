-- Apply as owner after the growth trail, parent leave, class homework and homework review migrations.
-- All existing identity, class, guardian and leave permissions remain unchanged.
BEGIN;
REVOKE ALL PRIVILEGES ON TABLE public.growth_trail_notes, public.growth_trail_audience,
    public.growth_trail_comments, public.growth_trail_feedback, public.growth_trail_media,
    public.growth_trail_parts, public.growth_trail_events FROM PUBLIC, enhe_trial_app_a1485;

GRANT SELECT, INSERT (tenant_id,campus_id,id,author_id,class_ref,day,content,excerpt,media_count,kind),
    UPDATE (content,day,excerpt,media_count,updated_at,version), DELETE
    ON public.growth_trail_notes TO enhe_trial_app_a1485;
-- Audiences and chunks are removed by their parent foreign keys only.
GRANT SELECT, INSERT ON public.growth_trail_audience, public.growth_trail_parts TO enhe_trial_app_a1485;
GRANT SELECT, INSERT (tenant_id,campus_id,note_id,id,reply_to,author_id,is_staff,body), UPDATE (body,version)
    ON public.growth_trail_comments TO enhe_trial_app_a1485;
GRANT SELECT, INSERT (tenant_id,campus_id,note_id,comment_id,actor_id,kind), DELETE
    ON public.growth_trail_feedback TO enhe_trial_app_a1485;
GRANT SELECT, INSERT (tenant_id,campus_id,id,author_id,class_ref,mime,size_bytes),
    UPDATE (note_id,received,updated_at), DELETE ON public.growth_trail_media TO enhe_trial_app_a1485;
GRANT SELECT (tenant_id,campus_id,note_id,actor_id,action,created_at),
    INSERT (tenant_id,campus_id,id,note_id,actor_id,action,comment_id)
    ON public.growth_trail_events TO enhe_trial_app_a1485;
GRANT SELECT (reason_note), INSERT (reason_note), UPDATE (reason_note)
    ON public.leave_requests TO enhe_trial_app_a1485;
-- Student submissions are append-only. Role checks and tenant isolation are also
-- enforced at every request, including Range and each media part.
GRANT SELECT, INSERT (tenant_id,campus_id,note_id,reviewer_id,deadline),
    UPDATE (closed,version,reviewer_id) ON public.homework_collections TO enhe_trial_app_a1485;
GRANT SELECT, INSERT (tenant_id,campus_id,note_id,student_id,linked),
    UPDATE (version,turn,state,draft) ON public.homework_slots TO enhe_trial_app_a1485;
GRANT SELECT, INSERT (tenant_id,campus_id,slot_id,turn,author_id,message,files,late)
    ON public.homework_submissions TO enhe_trial_app_a1485;
GRANT SELECT, INSERT (tenant_id,campus_id,slot_id,turn,reviewer_id,feedback,corrected),
    UPDATE (withdrawn_at,reason) ON public.homework_releases TO enhe_trial_app_a1485;
GRANT SELECT, INSERT (tenant_id,campus_id,release_id,member_id)
    ON public.homework_reads TO enhe_trial_app_a1485;
GRANT SELECT, INSERT (tenant_id,campus_id,note_id,slot_id,member_id,action,request_id,fingerprint,detail)
    ON public.homework_activity TO enhe_trial_app_a1485;
GRANT SELECT, INSERT (tenant_id,campus_id,id,author_id,slot_id,size_bytes,mime),
    UPDATE (received,seconds,updated_at,attached_turn), DELETE ON public.homework_files TO enhe_trial_app_a1485;
GRANT SELECT, INSERT, UPDATE (checksum,encrypted) ON public.homework_parts TO enhe_trial_app_a1485;
GRANT SELECT (user_id,display_name) ON public.invite_auth_accounts TO enhe_trial_app_a1485;
COMMIT;
