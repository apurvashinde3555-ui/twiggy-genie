create table if not exists users (
  id serial primary key,
  email text unique not null,
  password_hash text not null,
  created_at timestamptz default now()
);

create table if not exists profiles (
  user_id int primary key references users(id) on delete cascade,
  address text,
  city text,
  diet text check (diet in ('veg','jain','eggetarian','non-veg')),
  allergens text[] default '{}',
  budget int
);

create table if not exists confirmations (
  id text primary key,
  user_id int not null references users(id),
  cart_hash text not null,
  expires_at timestamptz not null,
  used boolean default false,
  needs_second boolean default false
);
alter table profiles add column if not exists lat double precision;
alter table profiles add column if not exists lng double precision;

create table if not exists restaurants (
  id text primary key,
  name text not null,
  city text not null,
  cuisine text not null,
  description text,
  lat double precision not null,
  lng double precision not null,
  rating numeric(2,1),
  open_hours text,
  is_open boolean not null,
  price_band int
);

create table if not exists dishes (
  id text primary key,
  restaurant_id text not null references restaurants(id),
  name text not null,
  veg_type text not null check (veg_type in ('veg','egg','nonveg')),
  jain_friendly boolean not null,
  spice_level int not null,
  allergens text[] not null default '{}',
  price int not null,
  prep_minutes int not null,
  rating numeric(2,1)
);
ALTER TABLE dishes
ADD COLUMN IF NOT EXISTS allergen_status text
NOT NULL DEFAULT 'unknown'
CHECK (allergen_status IN ('unknown', 'verified'));

create table if not exists carts (
  user_id int primary key references users(id) on delete cascade,
  restaurant_id text references restaurants(id),
  updated_at timestamptz default now()
);

create table if not exists cart_items (
  user_id int not null references users(id) on delete cascade,
  dish_id text not null references dishes(id),
  quantity int not null check (quantity > 0),
  primary key (user_id, dish_id)
);

create table if not exists orders (
  id serial primary key,
  user_id int not null references users(id),
  restaurant_id text not null references restaurants(id),
  items jsonb not null,
  total int not null,
  address text,
  eta_minutes int,
  status text not null default 'PLACED',
  created_at timestamptz default now()
);

create table if not exists order_events (
  id serial primary key,
  order_id int not null references orders(id) on delete cascade,
  status text not null,
  at timestamptz default now()
);

create index if not exists dishes_restaurant_idx on dishes(restaurant_id);