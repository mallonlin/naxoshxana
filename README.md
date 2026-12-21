# Nexoshxana Admin Portal (separate website)

This is a standalone admin website, separate from the public patient/doctor website. It connects to the SAME Firebase project and Firestore collections: `users`, `doctors`, and `appointments`.

## Run locally

```bash
cd nexoshxana-admin-site
python3 -m http.server 5501
```

Open http://localhost:5501

## Required admin security setup

This portal intentionally requires BOTH:
1. `users/{uid}.role == "admin"`
2. Firebase Authentication custom claim `admin: true`

The Firestore rules must also check the custom claim. Do not grant admin access by editing browser JavaScript or trusting a localStorage flag.

Set the custom claim using a trusted server with Firebase Admin SDK (never in browser code):

```js
await getAuth().setCustomUserClaims('ADMIN_USER_UID', { admin: true });
```

Also ensure the matching Firestore document `users/ADMIN_USER_UID` has `role: "admin"`. After setting claims, sign out and sign in again to refresh the ID token.

## Hosting

Deploy this folder as a separate Firebase Hosting site/target (or another domain/subdomain), while keeping the public website deployed separately. Both use the same Firebase project.

## Notes

- This is a browser-based admin frontend. It does not include a service-account key.
- Do not expose Firebase Admin SDK credentials in this folder.
- The existing Firestore rules must allow admin custom claims to read/write the relevant collections. Review rules before production use.
