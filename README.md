# Christmas Santa 🎅

A Christmas friend-group task app built with Expo React Native + TypeScript and Supabase.

## Included
- Email sign-up and sign-in
- Guest access (Supabase anonymous auth)
- Create friend groups and join by invite code
- Share an invite message/link
- Assign Christmas tasks, mark tasks complete
- Group chat with realtime refresh
- Red Christmas-themed mobile UI

## 1. Install
```bash
npm install
```

## 2. Create the Supabase backend
1. Create a project at https://supabase.com/dashboard.
2. Open SQL Editor and run all of `supabase/schema.sql`.
3. In Authentication → Providers, enable Email.
4. In Authentication → Providers → Anonymous Sign-Ins, enable anonymous sign-in.
5. In Project Settings → API, copy the Project URL and anon/public key.

## 3. Configure environment
Copy `.env.example` to `.env` and fill in:
```
EXPO_PUBLIC_SUPABASE_URL=your-project-url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

Never put a Supabase service-role key in the mobile app.

## 4. Run
```bash
npx expo start
```
Scan the QR code with Expo Go, or press `a` for Android / `i` for iOS.

## Notes / next production steps
- Supabase is required for shared groups, accounts, chat and tasks. Without credentials the app displays setup guidance.
- The shared invitation message includes a web URL placeholder at `https://christmassanta.app/join/<CODE>`; the in-app join-by-code flow is functional. Configure a real web landing/deep-link host before distributing public invitation links.
- The task form currently assigns to a group member automatically (the first available friend). A member picker and push-notification delivery are planned follow-ups.
- Enable Realtime for the `tasks` and `messages` tables in Supabase if the project does not enable it automatically.
- Review and tighten RLS policies for your production privacy requirements before public launch.
