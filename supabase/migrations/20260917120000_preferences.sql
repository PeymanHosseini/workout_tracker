-- Per-user display preferences. Kept on the profile so they follow the account to any device.
alter table profiles
  add column if not exists theme text not null default 'system'
    check (theme in ('system', 'light', 'dark')),
  add column if not exists language text not null default 'en'
    check (language in ('en', 'de', 'es'));
