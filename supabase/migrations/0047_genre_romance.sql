-- Romance, for the imported family libraries. Rated with the general
-- fiction template, like Horror & Thriller and Western.
insert into genres (genre, template) values ('Romance', 'Literary Fiction & Classics')
on conflict (genre) do nothing;
