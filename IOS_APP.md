# Nook for iPhone and iPad

The iPhone app is the Nook website inside a native shell ([Capacitor](https://capacitorjs.com)). Everything you build for the website shows up in the app the next time you build it, and it talks to the same Supabase project, so accounts, chats and calls are shared.

You do not need a Mac. GitHub builds it for you on one of its Mac machines.

## Build it on GitHub

1. Put the whole project on GitHub (the same repository the Windows app uses).
2. In the repository go to Settings > Secrets and variables > Actions and add the secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the same two the Windows build uses). The optional variables `VITE_CONTACT_EMAIL`, `VITE_COMPANY_NAME` and `VITE_SITE_URL` are used too.
3. Open the Actions tab, choose **Build iPhone app** and press **Run workflow**.
4. After a few minutes the run has an artifact called **Nook-ios-unsigned**. Download it and unzip it to get `Nook-unsigned.ipa`.

## Put it on your iPhone

The file is not signed, because signing needs an Apple account. Pick one:

- **AltStore or Sideloadly** (free Apple ID): open the `.ipa` with either one and install it. Apps installed this way expire after 7 days with a free Apple ID and need re-installing.
- **Apple Developer account** (paid): sign the `.ipa` with your certificate and upload it to App Store Connect / TestFlight. A signed build needs the app to be signed in Xcode or with a tool such as `fastlane`; the workflow here does not hold your certificates.

## What the app does

- Loads the bundled website, so it opens instantly and keeps working through short network drops.
- Camera and microphone are allowed for calls (the permission texts are added during the build).
- The status bar and background match Nook's dark theme.
- Calls keep their audio when you switch apps (the audio background mode is on).

## Honest notes

- This was set up without a Mac or Xcode, so the workflow has not been run. The first run may need small fixes. If a step fails, open the run log and send me the failing step.
- Push notifications on iPhone need an Apple push certificate and are not set up here. The website's own notifications work when Nook is added to the Home Screen on iOS 16.4 or newer.
- Apple reviews apps before the App Store. A chat app with user-made content needs a report and block feature (Nook has both) and a privacy policy link (it has one).

## Change the app

The Capacitor settings are in `ios-app/capacitor.config.json`. The Xcode project is created fresh on every build, so there is nothing else to edit. To work on it on a Mac: `cd ios-app && npm install && npm run build --prefix .. && npx cap add ios && npx cap open ios`.
