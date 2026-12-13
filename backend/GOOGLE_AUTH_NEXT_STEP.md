# Google Login – Acadexa final authentication

The starter can run immediately with role email/password login. For the intended college deployment, Student Login should use Google Workspace.

## Required flow

1. Admin preloads student records with the official college email.
2. Student clicks `Continue with Google`.
3. Google authenticates the account.
4. Backend verifies the Google ID token.
5. Backend checks the verified email against the Student collection.
6. If the email is not pre-registered, reject access.
7. If it matches, create a session/token tied to the internal Student `_id`.
8. All attendance, marks and notifications are queried by that internal `_id`.

Do NOT trust an enrollment number sent by the browser to decide whose records are returned.

For deployment, add Google's official OAuth credentials and restrict the Workspace domain. Keep client secrets server-side.
