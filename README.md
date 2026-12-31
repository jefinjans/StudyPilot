# StudyPilot

<img src="assets/studypilot-icon.png" width="88" alt="StudyPilot logo, a mint compass and open book">

StudyPilot is an offline, Android-first planner for organizing coursework, fitting study around deadlines, and tracking focused time. It uses Expo SDK 58, React Native, TypeScript, Expo Router, Expo SQLite, and React Native SVG. All study records are stored on the device.

## Install on Android

[Download StudyPilot v0.5.0 for Android (ARM64 APK)](https://github.com/jefinjans/StudyPilot/releases/download/v0.5.0-preview/StudyPilot-0.5.0-arm64.apk)

Open the signed APK on your phone to install StudyPilot. The standalone app runs offline and stores study data on the device. The v0.5.0 preview uses the original launcher icon. The new StudyPilot artwork and launcher configuration are included in the current source on `main`, but they have not been rebuilt into an installable update with the original signing key.

Use the [named original project ZIP](https://github.com/jefinjans/StudyPilot/releases/download/v0.5.0-preview/StudyPilot-v0.5.0.zip) for the exact tested preview source. Do not replace the installed app using a differently signed build or uninstall it merely to change the icon; existing study data may be lost.

## Screenshots

Captured from the running Expo Web preview with sample data.

| Today | Planner | Progress |
| --- | --- | --- |
| <img src="docs/screenshots/today.png" width="240" alt="Today dashboard with scheduled blocks and focus totals"> | <img src="docs/screenshots/plan.png" width="240" alt="Planner with study availability and scheduled work"> | <img src="docs/screenshots/progress.png" width="240" alt="Progress dashboard with focus time and a study chart in dark mode"> |

## What you can do

| Tab | Features |
| --- | --- |
| Today | See today’s study blocks, upcoming exams, overdue work, pending and completed tasks, topic progress, focus totals, and your streak. |
| Subjects | Add and edit subjects, colours, priorities, chapters, topics, exams, and study or assignment tasks. Complete or reopen tasks and topics. Subjects with task or study history are archived when removed and can be restored. |
| Plan | Set weekly minute budgets and date overrides. Generate and review today’s or the next seven days’ plan. Move individual blocks, complete blocks, and revise plans after missed work. |
| Focus | Start a manual session or Pomodoro, optionally linked to a task or today’s block. Pause, resume, skip breaks, save focus time, and review recent sessions. |
| Progress | View 7-day and 28-day charts, weekly comparisons, task completion, subject-wise topic progress and focus time, and study streaks. |

Use **Today → gear icon** to choose Light, Dark, or Follow device. The preference is saved locally.

## Run on Windows

Install Node.js 24 LTS and use Expo Go with SDK 58 support. If you downloaded the ZIP to Downloads, run the following in PowerShell:

```powershell
Set-Location "$env:USERPROFILE\Downloads"
Expand-Archive -LiteralPath .\StudyPilot-v0.5.0.zip -DestinationPath .\StudyPilot-v0.5.0
Set-Location .\StudyPilot-v0.5.0\StudyPilot
Get-Item .\package.json
npm.cmd ci
```

Once installation succeeds, run this from the folder containing `package.json`:

```powershell
npx.cmd expo start --go --clear
```

Scan the new QR code in Expo Go. With an Android emulator running, press `a` in the Expo terminal. If connectivity over the local network fails, stop Expo with Ctrl+C and start it with `npx.cmd expo start --go --tunnel`. Initial installation and the Expo Go development server require connectivity.

If you already extracted the ZIP, open PowerShell in the inner StudyPilot folder that contains `package.json`, then run `npm.cmd ci`. The `.cmd` commands work with the standard Windows PowerShell execution policy.

## First walkthrough

1. In **Subjects**, add a subject and open it. Add a chapter and a topic, then add an exam and a task with an estimate and deadline.
2. In **Plan**, set at least 30 minutes for today using a date override. Select **Today**, generate a preview, and apply it.
3. Tap **Focus** on a block for today. Choose **Manual**, start, wait a few seconds, then pause, resume, and save the session.
4. Open **Progress** and check that the chart, focus total, and streak reflect the session. Mark the task or topic complete in **Subjects** and review the updated dashboard.
5. Choose **Dark** in Settings, close the app, and reopen it. Verify the theme, subject, scheduled block, and session are still present.

## Architecture

- `src/app/` declares Expo Router routes and initializes the SQLite database and appearance context.
- `src/features/` contains coursework editors, plan controls, focus tracking, and progress views.
- `src/domain/` contains calendar, planner, timer, and progress functions that can run independently of React Native.
- `src/db/repositories/` reads and writes app data. `src/db/migrations/` tracks schema versions. The app serializes local operations so screen refreshes and multi-step transactions use consistent data.
- `src/theme/` and `src/components/` share palette tokens, typography, and controls across screens.

### Data model

| Tables | Responsibility |
| --- | --- |
| `subjects`, `chapters`, `topics`, `exams`, `tasks` | Coursework, dates, priorities, difficulty, and explicit completion. |
| `weekly_availability`, `availability_overrides` | Default daily budgets and date-specific exceptions. Unset days have zero available minutes. |
| `plan_blocks` | Scheduled portions of a task, with planned, completed, missed, and superseded states. |
| `active_timer`, `study_sessions` | Recoverable timer state and recorded focus history. |
| `settings` | Appearance and Pomodoro durations. |

Starting from the Phase 1 database applies the new migrations transactionally and retains existing records and settings. Exam and plan dates are local calendar dates. Session durations use timestamps and are reported on the local day the session started. Streaks count days with saved focus time. A streak remains current through the following day, giving you time to study before it resets.

### How the planner works

1. Start with unfinished tasks in active subjects. Subtract linked focus time and any remaining credit from explicitly completed blocks. When the estimate has run out and the task is still open, budget 15 minutes for follow-up.
2. Use explicit task deadlines. For study tasks, target the day before the next exam when that is earlier. Place still-achievable deadlines first, then overdue work, then undated work. Use task priority, subject priority, topic difficulty, and a stable task ID to break ties.
3. Split work into blocks of up to 50 minutes. Respect each day’s remaining budget after logged work and any block linked to an active focus timer. Show leftover work and flag deadlines at risk.
4. Preview changes before applying them. Applying replaces adjustable blocks inside the selected window and keeps completed and missed history. You can move a block manually if the destination has room. Completing a block and completing its overall task are separate actions.

The Pomodoro timer uses elapsed timestamps. A completed focus period starts its break, and when the break ends the timer waits for you to resume the next focus period. Breaks and pauses contribute zero focused time.

## Verify the project

From the folder containing `package.json`:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npx.cmd expo-doctor
npx.cmd expo export --platform android --dev --output-dir dist --max-workers 1
```

The automated tests run the production repositories against SQLite and cover migration, coursework edits and validation, daily planning constraints, missed-work revision, focus calculations, reopening persistent data, and progress totals. GitHub Actions is configured to run static checks, tests, and Android bundling when the project is pushed. The Android walkthrough above checks the app on the device.

## Phase 6

Planned release work includes end-to-end Android verification. Future improvements include reminders, backup and restore, and calendar export.
