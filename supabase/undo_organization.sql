-- Optional non-destructive rollback. Do not undo subsequent manual decisions.
begin;
update public.thoughts set group_title=coalesce(previous_group,'')
where organization_original and not group_manual and image_url is null and merged_into is null;
-- Keep untouched backfilled transcriptions recoverable. Never hide edits or orphaned text.
update public.thoughts t set archived_transcript=true
from public.thoughts photo where photo.organization_original and photo.image_url is not null
and t.source_image_id=photo.id::text and t.revision=0 and not t.group_manual
and not coalesce(t.is_favourite,false) and t.content=coalesce(nullif(photo.extracted_text,''),photo.content);
commit;
-- Re-enable archived copies: update public.thoughts set archived_transcript=false where archived_transcript;
