# iOS Shortcuts and direct links

Loop has addresses that open an action directly:

| Action              | Address                  |
| ------------------- | ------------------------ |
| Morning check-in    | `#/checkin`              |
| Today's workout     | `#/entreno/hoy`          |
| Add 500 ml of water | `#/registro/agua?ml=500` |
| Log weight          | `#/registro/peso`        |
| Log food            | `#/registro/comida`      |
| Weekly review       | `#/revision`             |

Put `https://juanfehs.github.io/loop/` before each one.

> **iPhone limitation**
> iOS opens links in Safari, not in the installed app, and Safari's data is separate from the icon's. That's why direct links are mostly useful inside the installed app, on a computer or on Android. On iPhone, use the reminder automation below and open Loop from the icon: the check-in card appears at the top of Today.

### Check-in reminder every day at 6:30

1. Open the **Shortcuts** app and go to the **Automation** tab.
2. Tap **+** (or **New Automation**) and choose **Time of Day**.
3. Set **6:30**, repeat **Daily** and select **Run Immediately**.
4. Tap **New Blank Automation** and add the action **Show Notification** with the text "Check-in in Loop (30 s)".
5. Save. Every morning you'll see the notification; open Loop from the icon and tap the check-in card.

If you ever use Loop from Safari instead of the icon (not recommended), you can change the action to **Open URLs** with `https://juanfehs.github.io/loop/#/checkin`.

### Workout reminders

In **Settings → Your program** you can download a calendar file (`.ics`) with the 48 workouts and the kickboxing classes, with an alert 60 minutes before. Open it on the iPhone and tap **Add All** to put it in Calendar.
