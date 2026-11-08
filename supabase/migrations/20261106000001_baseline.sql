-- 01 of 3: BASELINE
--
-- Recreates the production schema as it stood before the security work, taken from the live
-- schema export of 6 November 2026. For building a NEW database only.
--
-- DO NOT RUN THIS ON PRODUCTION. Production already has all of this.
--
-- The allow-all policies below are not a mistake: they record what production has today.
-- 20261106000003_lockdown.sql removes them.

create extension if not exists pgcrypto with schema extensions;

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  card_type text,
  deck_items text[],
  is_rematch boolean not null default false,
  round_started boolean not null default false,
  search_mode text not null default 'default',
  search_lat double precision,
  search_lng double precision,
  search_label text,
  search_anchor_member_id uuid,
  travel_mode text not null default 'DRIVING',
  radius_miles integer not null default 5,
  round_phase text,
  delivery_mode text
);

create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now(),
  is_host boolean not null default false,
  lat double precision,
  lng double precision
);

create index group_members_group_id_idx on public.group_members (group_id);

create table public.swipes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  cuisine_name text not null,
  liked boolean not null,
  created_at timestamptz not null default now()
);

create index swipes_group_id_idx on public.swipes (group_id);
create index swipes_member_id_idx on public.swipes (member_id);

create table public.session_results (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  winning_cuisine text not null,
  decided_at timestamptz not null default now()
);

create index session_results_group_id_idx on public.session_results (group_id);

create table public.group_tallies (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null unique references public.groups (id) on delete cascade,
  candidate_cuisines text[] not null,
  winning_cuisine text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  skip_rematch boolean not null default false
);

create table public.group_restaurant_results (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null unique references public.groups (id) on delete cascade,
  cuisine_name text not null,
  search_center jsonb not null,
  restaurants jsonb not null,
  computed_at timestamptz not null default now(),
  radius_miles integer not null default 5
);

create table public.food_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  emoji text not null,
  description text,
  cuisine_name text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now()
);

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.swipes enable row level security;
alter table public.session_results enable row level security;
alter table public.group_tallies enable row level security;
alter table public.group_restaurant_results enable row level security;
alter table public.food_items enable row level security;

create policy "Allow all access to groups" on public.groups
  for all to public using (true) with check (true);
create policy "Allow all access to group_members" on public.group_members
  for all to public using (true) with check (true);
create policy "Allow all access to swipes" on public.swipes
  for all to public using (true) with check (true);
create policy "Allow all access to session_results" on public.session_results
  for all to public using (true) with check (true);
create policy "Allow all access to group_tallies" on public.group_tallies
  for all to public using (true) with check (true);
create policy "Allow all access to group_restaurant_results" on public.group_restaurant_results
  for all to public using (true) with check (true);
create policy "Allow all access to food_items" on public.food_items
  for all to public using (true) with check (true);

-- Explicit because newer Supabase projects may not grant these automatically.
grant usage on schema public to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;

alter publication supabase_realtime add table
  public.groups,
  public.group_members,
  public.swipes,
  public.session_results,
  public.group_tallies,
  public.group_restaurant_results;

-- 30 dishes, 2 per existing cuisine. `vegan` items also carry `vegetarian`, since vegan
-- is a subset of it — a "vegetarian" filter should still surface vegan dishes.
insert into food_items (name, emoji, description, cuisine_name, tags) values
  ('Margherita Pizza', '🍕', 'Classic tomato, mozzarella, and basil pizza.', 'Italian', '{vegetarian}'),
  ('Spaghetti Carbonara', '🍝', 'Egg, pecorino, and pancetta pasta.', 'Italian', '{}'),
  ('Beef Tacos', '🌮', 'Seasoned beef in a corn tortilla.', 'Mexican', '{}'),
  ('Guacamole', '🥑', 'Mashed avocado with lime and cilantro.', 'Mexican', '{vegan,vegetarian,gluten-free}'),
  ('Sushi Rolls', '🍣', 'Vinegared rice with fish and vegetables.', 'Japanese', '{}'),
  ('Ramen', '🍜', 'Noodle soup with pork broth and toppings.', 'Japanese', '{}'),
  ('Chicken Tikka Masala', '🍛', 'Grilled chicken in a creamy spiced tomato sauce.', 'Indian', '{spicy}'),
  ('Palak Paneer', '🥬', 'Spinach curry with paneer cheese.', 'Indian', '{vegetarian,gluten-free,spicy}'),
  ('Pad Thai', '🍜', 'Stir-fried rice noodles with peanuts and lime.', 'Thai', '{spicy}'),
  ('Green Curry', '🍛', 'Coconut curry with Thai basil and vegetables.', 'Thai', '{spicy,gluten-free}'),
  ('Kung Pao Chicken', '🍗', 'Stir-fried chicken with peanuts and chili peppers.', 'Chinese', '{spicy}'),
  ('Vegetable Dumplings', '🥟', 'Steamed dumplings filled with vegetables.', 'Chinese', '{vegan,vegetarian}'),
  ('Croissant', '🥐', 'Buttery, flaky laminated pastry.', 'French', '{vegetarian}'),
  ('Coq au Vin', '🍷', 'Chicken braised in red wine.', 'French', '{}'),
  ('Greek Salad', '🥗', 'Tomato, cucumber, olives, and feta.', 'Greek', '{vegetarian,gluten-free}'),
  ('Souvlaki', '🍢', 'Grilled skewered meat, often pork or chicken.', 'Greek', '{gluten-free}'),
  ('Bibimbap', '🍚', 'Mixed rice bowl with vegetables and gochujang.', 'Korean', '{spicy}'),
  ('Korean Fried Chicken', '🍗', 'Crispy double-fried chicken with a sweet-spicy glaze.', 'Korean', '{spicy}'),
  ('Pho', '🍲', 'Beef or chicken noodle soup with herbs.', 'Vietnamese', '{}'),
  ('Fresh Spring Rolls', '🥗', 'Rice-paper rolls with herbs, vermicelli, and shrimp or tofu.', 'Vietnamese', '{gluten-free}'),
  ('Paella', '🥘', 'Saffron rice with seafood, chicken, or vegetables.', 'Spanish', '{gluten-free}'),
  ('Patatas Bravas', '🥔', 'Fried potatoes with spicy tomato sauce.', 'Spanish', '{vegan,vegetarian,gluten-free,spicy}'),
  ('Hummus', '🧆', 'Blended chickpeas, tahini, and lemon.', 'Lebanese', '{vegan,vegetarian,gluten-free}'),
  ('Falafel', '🧆', 'Fried chickpea patties.', 'Lebanese', '{vegan,vegetarian}'),
  ('Cheeseburger', '🍔', 'Beef patty with cheese on a bun.', 'American', '{}'),
  ('BBQ Ribs', '🍖', 'Slow-cooked pork ribs with barbecue sauce.', 'American', '{gluten-free}'),
  ('Vegan Lentil Wat', '🌶️', 'Spiced red lentil stew served with injera.', 'Ethiopian', '{vegan,vegetarian,spicy}'),
  ('Doro Wat', '🍗', 'Spicy chicken stew, an Ethiopian staple.', 'Ethiopian', '{spicy,gluten-free}'),
  ('Feijoada', '🍖', 'Black bean and pork stew.', 'Brazilian', '{gluten-free}'),
  ('Brigadeiro', '🍫', 'Chocolate fudge balls, a classic Brazilian dessert.', 'Brazilian', '{vegetarian,gluten-free}');
