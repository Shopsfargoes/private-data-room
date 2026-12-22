# Release checklist (mark each pass or fail)
- [ ] supabase/tests/access_tests.sql passes
- [ ] Signed-out visitors cannot open any dashboard
- [ ] Investor sees only granted folders, files and search results
- [ ] Investor cannot upload, create folders, or open admin pages
- [ ] Expired and revoked investors are blocked, even while signed in
- [ ] Download is refused when not permitted
- [ ] Folder upload keeps its structure; a failed upload can be retried
- [ ] Version replacement keeps the old version
- [ ] Watermark shows the investor's email
- [ ] Activity page records uploads, access changes, views and logins
- [ ] Works on a phone and on desktop

# Not built yet
Multi-factor login, document rename/move/archive, search filters,
logout/failed-login/denied-access events, cleanup of files left by failed
uploads, server-side watermarking, previews for Office files.

# Before real documents
Paid hosting plans, custom email, backups of BOTH the database and the
stored files, a fixed supabase-js version, and a security review.