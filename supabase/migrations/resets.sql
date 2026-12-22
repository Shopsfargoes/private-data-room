delete from auth.mfa_factors
where user_id = (select id from auth.users where email = 'you@example.com');