/*
# Harden signup: enforce email domain matches requested role

1. Modified functions
- `handle_new_user`: now validates the signup email domain against the
  requested role server-side.
  - mentor  → email must end with @kalvium.com
  - student → email must end with @kalvium.community
  - Signup aborts with an error when the domain does not match, so a caller
    cannot self-promote to mentor with a non-Kalvium email.
2. Security
- No policy/grant changes.
*/

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  requested_role text := COALESCE(NEW.raw_user_meta_data ->> 'requested_role', 'student');
BEGIN
  IF requested_role = 'mentor' THEN
    IF NEW.email NOT LIKE '%@kalvium.com' THEN
      RAISE EXCEPTION 'Mentor signup requires an @kalvium.com email';
    END IF;
  ELSIF requested_role = 'student' THEN
    IF NEW.email NOT LIKE '%@kalvium.community' THEN
      RAISE EXCEPTION 'Student signup requires an @kalvium.community email';
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid role';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''), requested_role);

  UPDATE auth.users
    SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) ||
      jsonb_build_object('role', requested_role)
    WHERE id = NEW.id;

  RETURN NEW;
END;
$$;
