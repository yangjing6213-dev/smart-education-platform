-- Apply as owner after the growth trail, parent leave and class homework migrations.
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
COMMIT;
