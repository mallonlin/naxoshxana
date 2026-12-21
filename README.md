# Nexoshxana Admin Portal (Realtime Database)

Standalone admin site using Firebase **Authentication + Realtime Database** only (no Firestore).
Nodes: `users`, `doctors`, `appointments`, `staff`, `settings/platform`, `settings/roles`.

## Files
`index.html` · `admin.css` · `admin.js` · `firebase.js` · `database.rules.json`

## Run locally
```bash
python3 -m http.server 5501   # then open http://localhost:5501
```

## Admin account (no Admin SDK needed)
1. Authentication → Users → Add user (email + password); copy the UID.
2. Realtime Database → `users/<UID>` with `role: "admin"`, `name`, `email`.
3. Publish `database.rules.json` (Realtime Database → Rules). The rules check `users/<uid>/role == "admin"`.
4. Add your site domain (e.g. `mallonlin.github.io`) in Authentication → Settings → Authorized domains.

## Security
- The rules are the real protection; the UI only mirrors them. Without them, anyone could write to your data.
- `database.rules.json` is a starting point for the admin paths. The public website also needs access (e.g. reading approved doctors, creating appointments): add those rules before publishing, or the public site will break.
- Enable App Check and restrict the API key to your domains.
- Staff permissions in this UI only hide screens/buttons; they are not enforced by the rules.
- "Delete user" removes the database record only, not the Auth account. Adding a doctor/staff creates a record only, not a login.
- Never put service-account keys in this folder.
