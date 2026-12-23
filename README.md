# Christmas Santa 🎅

An offline-first Christmas friend-group planner built with Expo, React Native and TypeScript. It does not use Supabase, Firebase, an account system or a backend.

## Features
- Local profile and Christmas circle
- Add friends manually on this device
- Create tasks and choose who they are for
- Mark tasks complete and remove tasks
- Local Christmas notes board
- Share the circle name and local invite label
- Automatically save data on the device with AsyncStorage

## Run
```bash
npm install
npx expo start
```
Scan the QR code with Expo Go, or press `a` to open Android.

## Important limitation
This is a **single-device offline app**. The invite code is only a label and does not let friends join from their own phones. Friend names, tasks and notes are stored locally and are not synced or shared. A real multi-phone group, live chat and working join links require some communication service or backend. This version intentionally has none.

## Data
App data is stored in the app's local storage. Uninstalling the app or clearing its storage can remove that data. Use the in-app Reset button to clear the local profile and content.
