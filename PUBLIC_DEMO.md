# Clinic account access

The clinic dashboard requires a doctor or receptionist account. On the first
visit, create the doctor account from the sign-in page. The doctor can then
create and remove receptionist accounts from **Receptionists** in the doctor
dashboard. Use a unique username and a password of at least 8 characters.

User records and password hashes are stored in MongoDB. Configure a random
`JWT_SECRET` in `.env.local`; it signs short-lived access and rotating refresh
JWTs using separate derived keys. Refresh sessions are stored in MongoDB and
revoked on sign-out. Do not put account passwords in `.env.local`. The app also
requires its existing `MONGODB_URI` configuration.

The initial doctor-setup page is available only until the first doctor account
has been created. Keep the application reachable only by trusted staff while
performing this initial setup. WhatsApp webhook endpoints remain public so the
messaging provider can deliver events.
