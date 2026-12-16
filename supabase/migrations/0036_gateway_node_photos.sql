-- Photos for person/source bloodline roots (the "gateway starters"). They
-- have no row of their own anywhere -- just free text on books/tbr -- so,
-- like gateway_node_placement, they're keyed by the graph's node key.
create table if not exists gateway_node_photos (
  node_key text primary key,
  photo_url text not null,
  constraint gateway_node_photos_key_kind check (node_key like 'person:%' or node_key like 'source:%')
);
alter table gateway_node_photos enable row level security;
