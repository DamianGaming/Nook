# Nook on iPhone

Two ways, both free. Pick the first unless you want it in the App Store style.

## 1. Add to Home Screen (easiest, no PC needed, works today)

Nook is a full installable web app. On the iPhone:

1. Open your Nook website in **Safari** (it must be Safari).
2. Tap **Share**, then **Add to Home Screen**, then **Add**.

It opens full screen with its own icon, no browser bar, safe around the notch and home bar, and it keeps your
login. Notification pushes work on iOS 16.4 and later once it is added to the Home Screen (see WEB_PUSH.md).
Updates arrive automatically whenever you deploy the site, so you never reinstall.

Nook also shows a small hint about this on iPhones the first time you visit.

## 2. A real .ipa you drag on from your PC (sideload)

An iPhone app file can only be built by Apple's Xcode, which runs on a Mac. I cannot build or sign one from here,
so I set up a project that builds it **in the cloud on GitHub's free Mac** instead:

1. Put the Nook folder in a (private) GitHub repository.
2. Copy `ios-app/.github/workflows/build-ios.yml` to `.github/workflows/build-ios.yml` in the repo root.
3. In GitHub open **Actions > Build Nook iOS > Run workflow**. In about ten minutes download the **Nook-ipa** artifact (`Nook.ipa`).
4. On your Windows PC install **Sideloadly** (sideloadly.io, free) and iTunes/iCloud from apple.com (not the Microsoft Store versions).
5. Plug in the iPhone, drag `Nook.ipa` into Sideloadly, sign in with your Apple ID, press Start.
6. On the iPhone: Settings > General > VPN & Device Management > trust your Apple ID. Turn on Developer Mode if asked.

Limits Apple sets, not Nook: a free Apple ID can keep a sideloaded app for **7 days**, then Sideloadly must re-sign it
(it can refresh automatically while the PC is on the same Wi-Fi). A paid Apple Developer account ($99/year) lifts that
and allows TestFlight and the App Store. Calls with camera and microphone work the same as on the website.

Before the first build, open `ios-app/capacitor.config.json` and change `appId` (`studio.mega.nook`) if you want your own.
In the Nook site settings, the app loads your built site files from inside the app, so it needs the same Supabase
keys in your `.env` at build time as the website.

This path is untested: I could not run Xcode or a real iPhone here.
