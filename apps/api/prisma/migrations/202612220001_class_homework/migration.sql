ALTER TABLE growth_trail_notes
    ADD COLUMN kind TEXT NOT NULL DEFAULT 'trail',
    ADD CONSTRAINT growth_trail_note_kind CHECK (kind IN ('trail', 'homework'));

CREATE INDEX growth_trail_notes_kind_feed
    ON growth_trail_notes (tenant_id, campus_id, kind, day DESC, published_at DESC, id);
