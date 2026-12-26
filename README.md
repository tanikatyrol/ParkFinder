# ParkFinder

Find a car park, and remember where you left the car. Built for Malaysia (data also covers Singapore and Brunei).

**Your app:** https://parkfinder-pi.vercel.app

## What it does

- **Find a car park:** near you, or near a mall, station or area. List or map, filtered to free or covered, with directions in Google Maps, Waze or Apple Maps.
- **Saved car parks:** star the ones you use and add your own price or tip.
- **Save My Parking:** one tap saves where the car is (GPS), or add photos, floor, zone, bay, notes and an optional reminder.
- **Find My Car:** your photos and bay number, how long you have been parked, how far away you are, and walking directions.
- **History:** earlier parking spots, which you can view, edit, delete or park at again.
- **More than one vehicle:** a second car or a motorbike, each with its own current spot. Add them under **Settings → Manage vehicles**.
- **Shared family car:** invite family with a link, so everyone can see where the car is (needs accounts).
- **Admin dashboard:** for your account only, add, edit and delete accounts from inside the app ([set it up](#admin-dashboard)).
- **Light and dark mode:** follows your phone, or choose under **Settings → Appearance**.
- **Works with no signal.** Basement car parks are fine. Open the app once while online first.
- **Installs on your phone** like a normal app.
- **Accounts and cloud backup**, once you connect Supabase (below).

## 1. Try it now

Open the link. On your first visit, a short introduction shows how ParkFinder works (you can replay it from **Settings**). Then you can start saving spots straight away.

Until you connect Supabase, there are no accounts: everything you save stays in that browser, on that phone only.

### What the car park information can't tell you

It comes from [OpenStreetMap](https://www.openstreetmap.org/copyright), which volunteers maintain:

- Most car parks have no name, so they are described by what is next to them.
- Price, opening hours and height limits are usually missing. The app says "not recorded" rather than guessing.
- There is no live count of free spaces: no open source publishes one.

Anyone can fix the map: use **Report it to OpenStreetMap** on a car park's page. Fixes reach the app at the next data update.

## 2. Put it on your phone

- **iPhone:** open the link in Safari, tap **Share** (under **⋯** on newer iPhones), then **Add to Home Screen**.
- **Android:** open it in Chrome, tap the **⋮** menu, then **Install app** or **Add to Home screen**.

Allow **location** when your phone asks.

On iPhone, install it before you start saving real spots. Safari can delete a website's data if you don't visit for about a week, and the installed app keeps its own separate storage.

## 3. Turn on accounts and cloud backup

This takes about 15 minutes and Supabase has a free plan. Do the steps in order. Google sign-in (step 7) is optional and takes a few minutes more.

### Step 1: Create a Supabase project

Sign up at [supabase.com](https://supabase.com) and choose **New project**. For Malaysia, pick the **Singapore** region and keep the other settings as they are. Supabase asks for a database password: save it somewhere, although the app never needs it.

### Step 2: Create the database

1. In Supabase, open **SQL Editor** and start a new query.
2. Open [`supabase/migrations/20261222000000_parkfinder.sql`](supabase/migrations/20261222000000_parkfinder.sql), copy **all** of it, and paste it in.
3. Press **Run**. You should see "Success". It is safe to run again.
4. Do the same with [`supabase/migrations/20261222060000_delete_account.sql`](supabase/migrations/20261222060000_delete_account.sql).
5. Then with [`supabase/migrations/20261223000000_vehicles.sql`](supabase/migrations/20261223000000_vehicles.sql), for more than one vehicle and sharing.
6. Then with [`supabase/migrations/20261223120000_admin.sql`](supabase/migrations/20261223120000_admin.sql), for the [admin dashboard](#admin-dashboard).

This creates the tables, a private photo folder, and the rules that stop people seeing each other's records unless they share a car. It also limits each account to 10,000 records, 1,000 photos and 20 vehicles, and lets people delete their own account.

**Already set up?** Run any script you haven't run yet, before the new version of the app goes live. Your records stay as they are.

### Step 3: Copy two values

Click **Connect** at the top of your Supabase project and copy:

- the **Project URL** (`https://something.supabase.co`)
- the **Publishable key** (starts with `sb_publishable_`)

> Never use the **secret** or **service_role** key. Anyone using your app could read it.

### Step 4: Give them to Vercel

1. In [Vercel](https://vercel.com), open the **parkfinder** project, then **Settings → Environment Variables**.
2. Add these two, for **Production** and **Preview**:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | your Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | your Publishable key |

3. Open **Deployments**, click **⋯** on the newest one, then **Redeploy**. Untick "Use existing Build Cache".

The app now asks people to sign in (after the introduction, on their first visit).

### Step 5: Tell Supabase where your app lives

In Supabase, open **Authentication → URL Configuration**:

- **Site URL:** `https://parkfinder-pi.vercel.app`
- **Redirect URLs:** add `https://parkfinder-pi.vercel.app/**` and `http://localhost:3000/**`

Without this, the links in sign-up and password emails go to the wrong place.

### Step 6: Decide how email works

Supabase's built-in email is for testing only. It **sends only to members of your Supabase team, at most 2 emails an hour**.

- **Just you, or testing:** turn off **Authentication → Sign In / Providers → Email → Confirm email**. New accounts then work at once. Use the same email as your Supabase login, so password-reset emails can reach you.
- **Other people will use it:** set up **Authentication → Emails → SMTP Settings**, and keep **Confirm email** on. The free way, with no domain of your own, is Gmail:
  1. Turn on 2-Step Verification for the Google account, then create an [app password](https://myaccount.google.com/apppasswords).
  2. In SMTP Settings, enter host `smtp.gmail.com`, port `465`, your Gmail address as both sender email and username, and the app password as the password.

  Services such as Resend, Postmark or Brevo also work (you will usually need your own domain).

### Step 7: Sign in with Google (optional)

Adds a **Continue with Google** button next to email and password. It's free, and signing in with Google sends no email. Someone who already has an account with the same address gets that account.

1. In Supabase, open **Authentication → Sign In / Providers → Google**. Copy the **Callback URL** (`https://something.supabase.co/auth/v1/callback`) and leave the page open.
2. In the [Google Cloud console](https://console.cloud.google.com/), create a project, open **Google Auth Platform** and press **Get started**. Enter the app name (ParkFinder) and your email, and choose **External** as the audience.
3. Under **Data Access**, make sure `openid`, `userinfo.email` and `userinfo.profile` are listed, and add nothing else.
4. Under **Clients**, create a client of type **Web application**. Add the Callback URL under **Authorised redirect URIs**.
5. Copy the **Client ID** and **Client secret** into the Supabase page, turn **Google** on and **Save**. The secret stays in Supabase: it never goes into this code or Vercel.
6. In Google, open **Audience** and press **Publish app**, so that any Google account can sign in.

The button appears the next time someone opens the sign-in screen; no redeploy is needed. Google's screen names your `something.supabase.co` address rather than ParkFinder, unless you go through Google's brand verification.

### Check that it works

1. Open your app and create an account.
2. Save a parking spot with a photo.
3. In Supabase, open **Table Editor → parking_sessions**. Your record should be there.
4. Sign in on another device. The same record should appear.

Records saved on a phone before you connected accounts move into the first account that signs in on that phone, then upload like any others. Saved car parks and their notes are not backed up: they stay on the phone.

## Sharing a car with family

1. Open **Settings → Manage vehicles** and tap your car (or add one).
2. Tap **Make an invite link**, and send it to them. It works for 7 days.
3. They open it, sign in or create their own account, and tap **Join**.

Sharing is per vehicle: your other vehicles and their records stay private.

- Family see the car's parking records, with their photos and notes, including earlier ones. Everyone sharing it can see each other's email address.
- They can save new spots, edit a record and mark the car as found. Only the person who saved a record, or the car's owner, can delete it.
- A reminder rings only for the person who saved that spot.
- You can remove someone at any time. That also turns off your invite links.

Other phones catch up within a minute while the app is open, or as soon as it's reopened. There are no push notifications.

## Admin dashboard

The admin account gets **Settings → Manage users**: each account's email, when it joined and last signed in, with buttons to add, edit and delete. No one else sees it.

To set it up, after step 3:

1. In Supabase, open **Edge Functions → Deploy a new function → Via editor**. Name it `admin-users`, replace the example with all of [`supabase/functions/admin-users/index.ts`](supabase/functions/admin-users/index.ts), and deploy. With the Supabase CLI: `supabase functions deploy admin-users`. Do this again if the file changes.
2. Make your own account an admin. In the **SQL Editor**, with your email:

   ```sql
   update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role": "admin"}'
   where email = 'you@example.com';
   ```

3. Sign out of the app and back in.

The function runs on Supabase, so the secret key is never in this code, Vercel or the browser. It refuses anyone who isn't an admin.

- You can't delete your own account, and the admin has no **Delete account** button.
- The app can't make anyone else an admin. The only way is the SQL above, run from your Supabase project.
- Deleting someone removes their account, records, photos and vehicles. People sharing a car with them lose it, but keep their own records.
- Accounts you add can sign in straight away; no email is sent. Setting a new password signs that person out everywhere.

## Car park data

`scripts/parking-data/build.py` turns an OpenStreetMap extract into the files in `public/data`. The **Parking data** workflow in GitHub runs it every Monday at 03:17 Malaysia time and commits any change. GitHub only runs schedules from the `main` branch, so it starts once this code is merged; each data commit to `main` then publishes the app again. The data is © OpenStreetMap contributors under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/).

## Publishing changes

Vercel builds every push to GitHub automatically. A change merged into `main` goes live at your app address. Pushes to other branches get a separate preview link, which may ask you to log in to Vercel.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| No sign-in screen after adding the variables | Check the two names are exact, then **Redeploy** (step 4). |
| "Supabase settings need attention" | One of the two values is missing or wrong. |
| "Database tables not found", "Photo storage not found" or "Account deletion isn't set up" | Run the SQL scripts (step 2). |
| "This invite link has expired or been turned off" | Ask the car's owner for a new link. |
| "The admin service isn't set up yet" | Deploy the `admin-users` function ([admin dashboard](#admin-dashboard)). |
| "The server can't email this address yet" | See step 6. |
| No **Continue with Google** button | Google isn't turned on and saved in Supabase (step 7). |
| Google shows "redirect_uri_mismatch" | The redirect URI in Google must be exactly Supabase's Callback URL (step 7). |
| Google shows "disallowed_useragent" | The link was opened inside another app, such as Instagram. Open it in Safari or Chrome. |
| "Google sign-in didn't finish" every time | Paste the Client ID and secret into Supabase again (step 7). |
| Sign-up or password emails stop arriving | If you send through Gmail, changing your Google password cancels the app password. Make a new one (step 6). |
| An email link opens `localhost` or the wrong site | See step 5. |
| "That email link has expired or was already used" | Request a new one. Some email scanners open links before you do. |
| No GPS | Allow location for the site. Underground there may be no signal, so add the floor, bay and a photo. |
| The reminder did not go off | On phones that support scheduled alerts, the alert fires even with ParkFinder closed (keep notifications allowed). Otherwise it only shows while ParkFinder is open or recently used. Use **Add to calendar** for a sure alarm. |
| Sync stops, or "Accounts are unavailable at the moment" | Free Supabase projects pause when unused. Restore it from the Supabase dashboard. People already signed in can still see what's on their phone. |
| The link asks you to log in to Vercel | In Vercel: **Settings → Deployment Protection**. |

## Privacy

- Without accounts, your records never leave your browser. Maps are loaded from OpenStreetMap, which sees the area being shown.
- Searching for car parks runs on your phone, using data files the app downloads for that area. Tapping a directions button sends the destination to that maps app.
- With accounts on, each person can only reach their own records and photos, plus those of a car someone shared with them. The database enforces this (Row Level Security), not just the app. As the owner of the Supabase project, you can see everything stored in it.
- People can delete their account, with all its records and photos, under **Settings → Delete account**. Admins can't delete their own.
- The admin sees every account's email address and sign-in dates, and can change passwords or delete accounts. The dashboard shows no one's records or photos, but an admin who sets someone's password could then sign in as them.
- When someone signs in with Google, Supabase keeps the name, email and profile picture link that Google sends. The app only shows the email.
- Photos are resized before saving, which also removes the location data hidden inside them.
- Signing out removes your records from that phone. They stay in your account. If something hasn't uploaded yet, the phone keeps its copy until you sign in again. Saved car parks stay on the phone, shown only to the same account.

## For developers

Needs Node.js 22 or newer.

```bash
npm install
cp .env.example .env.local   # optional: leave the values empty to run without accounts
npm run dev                  # http://localhost:3000
npm run check                # lint, type check, tests, production build
```

Offline support and installing only work in a production build (`npm run build && npm start`).

Built with Next.js, TypeScript, Tailwind CSS, Supabase and Leaflet (OpenStreetMap).

| Folder | Contents |
| --- | --- |
| `src/app` | Pages |
| `src/components` | Screens and interface pieces |
| `src/lib` | Saving on the device, syncing, Supabase, helpers |
| `supabase/migrations` | Database setup scripts, run in order |
| `supabase/functions` | The admin dashboard's server side |
| `scripts/parking-data` | Builds the car park data (Python, needs `osmium`) |
| `public` | Offline support and icons |
| `tests` | Automated tests, including the database access rules |
