-- Usernames are unique without regard to capitalization.
-- Original casing remains stored for display and profile URLs.
create unique index if not exists profiles_username_lower_key
  on public.profiles (lower(username))
  where username is not null;
