-- Turkish joins the supported languages.
alter table profiles drop constraint if exists profiles_language_check;
alter table profiles add constraint profiles_language_check
  check (language in ('en', 'de', 'es', 'tr'));
