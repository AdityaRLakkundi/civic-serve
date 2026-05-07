# CivicTrack AI

Smart Public Complaint and Issue Tracking System for hackathon demos.

## What is included

- Separate connected pages for Home, Login/Register, Report, Tracker, Admin, and Analytics.
- Node.js backend with API routes for login, complaints, status updates, and reset.
- JSON-file storage in `data/db.json` when the backend is running.
- Citizen login/register demo with OTP-style validation.
- Complaint form with category, description, GPS/manual location, and media upload preview.
- AI-style categorization from description and file name.
- Priority detection for urgent civic issues.
- Duplicate complaint warning for active issues in the same area/category.
- Live complaint tracker with the full status flow.
- Admin dashboard for status updates and officer assignment.
- Analytics for issue categories, area reports, and notifications.
- Responsive dark government-tech interface.

## Run

Start the backend:

```bash
npm start
```

Then open:

```text
http://localhost:3000
```

Navigation links connect all pages. Use **Reset demo** in the top bar to restore seeded complaints.

You can still open `index.html` directly as a fallback, but that uses browser `localStorage` instead of the backend.

## Backend API

- `GET /api/state` - current user, complaints, and notifications.
- `POST /api/login` - demo login/register with `{ name, contact, otp }`.
- `POST /api/complaints` - create a complaint.
- `PATCH /api/complaints/:id` - update complaint status/officer fields.
- `POST /api/reset` - restore demo data.

## Demo Flow

1. Register with any name, contact, and any 6-digit OTP.
2. Continue to the Report page and submit a complaint.
3. Try descriptions like `large pothole near bus stop` or `garbage overflow near market`.
4. View the complaint in the Tracker page.
5. Open Admin and advance the complaint status.
6. Show Analytics updating after the new complaint.

## MVP Scope

This version is a full-stack hackathon prototype. The next production step would be replacing JSON storage with MongoDB/Firebase, adding real authentication, file storage, officer accounts, and real AI/location APIs.
