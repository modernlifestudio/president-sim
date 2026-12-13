# App Privacy answers (App Store Connect > App Privacy)

- Do you or your third-party partners collect data from this app? **No, we do not collect data from this app.** Result label: **Data Not Collected**.
- Tracking: **No**. (Matches app.json privacyManifests: NSPrivacyTracking false, no tracking domains, no collected data types.)
- Why this is true: no accounts, analytics, ads, crash SDKs or own servers. Saves stay on device (AsyncStorage) and, optionally, in the player's own iCloud key-value store. Purchases go through Apple StoreKit. Reminders are local notifications.
- Required-reason APIs declared in the privacy manifest: UserDefaults (CA92.1), FileTimestamp (C617.1, 0A2A.1, 3B52.1), SystemBootTime (35F9.1), DiskSpace (E174.1, 85F4.1). Verified in a local `expo prebuild` on 13 Dec 2026: 9 API entries in PrivacyInfo.xcprivacy.
- Privacy Policy URL: https://modernlife.studio/president-sim-privacy-policy/ (published 13 Dec 2026, HTTP 200; President Sim-specific, same style as the other Modern Life Studio app policies).

