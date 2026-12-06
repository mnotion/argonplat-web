-- Usernames are unique by exact value; case variants are distinct.
-- Keep profiles_username_key (username) and remove lower(username) uniqueness.
drop index if exists public.profiles_username_lower_key;
