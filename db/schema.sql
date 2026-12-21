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