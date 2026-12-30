# LAAG

**Travel together. Settle simply.**

LAAG is an offline-first travel budgeting and group expense application built primarily with **React and TypeScript**. One organizer manages the entire travel crew, records who paid and who shared each expense, tracks actual repayments, and generates financial statements. Participants need neither accounts nor devices.

The application runs in browsers as an installable PWA and is packaged for Android and iOS with Capacitor. There is **no backend, authentication, registration, API, or hosted database**.

## What you can do

- Create, edit, delete, complete, and archive trips.
- Record destination, dates, description, currency, and estimated budget.
- Add unlimited participants, rename them, and deactivate/reactivate them without losing history.
- Remove participants only when they have no financial references.
- Record expenses with multiple payers and equal, custom amount, percentage, or weighted-share splits.
- Edit/delete expenses and filter history by name, category, participant, and date range.
- View budget utilization, remaining budget, category breakdowns, and individual assigned spending.
- See contributions, expense shares, original net balances, and payment-adjusted remaining balances.
- Track recommended settlements separately from real payments; record partial and full payments, dates, methods, and notes.
- Download/share complete-trip and individual-participant PDF statements, generated locally.
- Export JSON backups, merge distinct backups, or explicitly replace records after saving a recovery backup.

The supplied LAAG logo is used in the interface, PWA icons, native launcher icons, and splash artwork. The UI uses local Inter fonts, forest green, warm off-white, mint accents, and touch-friendly controls.

## Run locally

### Prerequisites

- Node.js **22.18 or newer** and npm; Node 24 is recommended.
- A modern browser with IndexedDB support.
- Internet access for the initial dependency installation only.

```powershell
npm ci
npm run dev
```

Open the localhost URL Vite prints. No environment variables, credentials, database server, or separate backend process are required.

### Test the production/offline build

```powershell
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

Open `http://localhost:4173`. Allow the initial load and service-worker installation to complete before disconnecting. Installed/previously loaded production builds work offline, including reports and local CRUD operations.

**The development server is not the offline PWA test environment.** PWA installation requires HTTPS or localhost. On a phone, a plain HTTP LAN development URL does not qualify; use a trusted HTTPS development setup or the native app.

Browser installation:

- Android/Chromium: browser menu -> Install app / Add to Home screen.
- iOS Safari: Share -> Add to Home Screen.
- Desktop Chromium: the install action in the address bar.

Data is tied to the browser origin and profile. Changing ports, browsers, app installations, or domains creates a different storage location. Transfer data with JSON backups.

## First trip

1. Choose **Plan a new trip** or **Trips -> New trip**.
2. Open **Participants** and add everyone, including the organizer.
3. Open **Expenses**, enter the total, choose payers, and choose included participants.
4. Use **Overview** to monitor the budget and **Balances** to inspect individual finances.
5. In **Settlements**, track a recommendation, then record money actually paid.
6. Use **Reports** for PDFs and **Settings** for regular backups.

For a single payer, a blank contribution means the whole expense amount. For multiple payers, enter each contribution explicitly. Contributions must exactly equal the total.

## Architecture

```text
React feature components
        |
Zustand snapshot / loading / mutation state
        |
LaagService (application workflows and backup validation)
        |
LaagRepository (validated mutations and operation queue)
        |
StorageAdapter (read and atomic update)
        |
DexieStorageAdapter -> IndexedDB

Pure TypeScript financial engine <-> services, reports, UI selectors
Local PDF/file services -> browser downloads or Capacitor Filesystem/Share
```

React components do not access IndexedDB. Zustand is not a second persistence layer: only successful database writes update the application snapshot. Database errors are surfaced, and a failed write never masquerades as a successful save.

The storage adapter exposes `read()` and transactional `update(change)`. A future SQLite implementation must preserve that atomic read/validate/write contract and can replace Dexie without changing components or calculations. Native SQLite is **not implemented in this release**.

Mutations validate the complete snapshot before persistence. Dexie performs the read and all dependent writes in one transaction, preventing partial restores and lost updates across concurrent database connections. The repository queue preserves operation ordering within an instance. A view refreshes when the document becomes visible; this is not a real-time multi-device or multi-tab synchronization service.

## Database schema

Database: `laag`, schema version **1**. Amounts are integer minor currency units.

| Table | Indexed fields | Stored information |
| --- | --- | --- |
| `trips` | `id`, `status`, `startDate` | Name, destination, start/end dates, currency, budget, description, status, creation/update timestamps |
| `participants` | `id`, `tripId` | Trip reference, name, active status |
| `expenses` | `id`, `tripId`, `date`, `category` | Name, amount, category, date, description, payer contributions, split method/inputs, canonical assigned shares, timestamps |
| `settlements` | `id`, `tripId`, `fromId`, `toId` | Agreed amount, sender/recipient, creation timestamp, embedded dated payment records |

Payers and assigned shares are arrays of `{ participantId, amount }`. Split inputs store `{ participantId, value }`. Payments store their own ID, amount, date, method, and notes. They remain embedded in their settlement so payment history is saved atomically.

Validation enforces valid calendar dates, unique identifiers, same-trip references, safe integer amounts, exact payer totals, canonical shares, distinct settlement parties, and payments no greater than the agreed amount.

## Financial decisions

- **Original net balance = contributions - assigned expense shares.**
- Positive means receivable; negative means owed.
- **Remaining balance = original net + payments sent - payments received.**
- Pending recommendations and pending tracked settlements are not actual payments.
- Unpaid tracked obligations reserve balances when generating *new* recommendations, preventing duplicate obligations.
- Recommendations use deterministic greedy debtor/creditor matching. They are valid transfers, not a promise of globally minimal transaction count.
- Equal, percentage, and weighted splits use integer arithmetic and the largest-remainder method. Ties are resolved by the saved input order.
- Percentage inputs use basis points: `33.33%` is stored as `3333`; the total must be `10000`.
- Weighted shares use non-negative whole-number weights with a positive total.
- Custom amounts must exactly equal the expense amount.
- BigInt intermediates prevent multiplication/rounding errors; stored values remain safe JavaScript integers.
- Supported currencies: PHP, USD, EUR, GBP, JPY, KRW, AUD, CAD, SGD, THB, IDR, INR, KWD. Their minor-unit precision follows `Intl.NumberFormat`.
- Currency cannot change after financial records exist. Cross-trip insights group currencies separately; there is no invented exchange rate.
- Budget warnings start at **80%** and become exceeded when spending is greater than the budget. Spending against a zero budget also warns.

Expenses can be edited/deleted after repayments. Original balances recalculate, but real payment history remains. Review outstanding fixed obligations after changes: cancel an unpaid obsolete obligation and retrack the current recommendation. Settlements with payments cannot be deleted. Deactivated participants remain in calculations and reports.

## Offline storage, backups, and recovery

Changes are automatically persisted when you save a form or perform an action. Reopening the app restores local records.

Production PWA assets, local fonts, the PDF font, and lazy-loaded code are precached. Updates are prompted rather than forcing an immediate reload while you are working. Service workers register only in browsers; Capacitor applications use their bundled local assets directly.

Backup format:

```json
{
  "app": "LAAG",
  "version": 1,
  "exportedAt": "2026-12-30T00:00:00.000Z",
  "data": {
    "trips": [],
    "participants": [],
    "expenses": [],
    "settlements": []
  }
}
```

- Imports are limited to **20 MB** and fully validated before writing.
- **Merge** preserves all existing records. Any ID conflict cancels the whole import.
- **Replace** requires saving a recovery export and explicitly verifying it before replacing local records.
- Restoration is atomic: validation or database failures leave existing records intact.
- Backups are plain JSON, not encrypted. Keep them in a safe location.
- Clearing site data, private browsing policies, OS storage eviction, or uninstalling can remove records. Request persistent storage in Settings when supported, but always keep backups.
- Capacitor uses local WebView IndexedDB in this version. Device storage retention still needs physical-device testing.

## PDFs and sharing

Complete statements include trip information, all participants, budgets/categories, detailed expenses and payer/share allocations, individual balances, tracked obligations, actual payment statuses/history, and remaining transfer recommendations.

Individual statements include the participant's shared expenses and contributions, assigned share, original and remaining balances, and related settlement/payment history.

PDFs paginate locally with jsPDF and bundled, OFL-licensed Noto Sans. No remote font or reporting service is used. Font coverage does not include every writing system or emoji; verify statements containing unsupported scripts before distribution.

- Browser: save through a download; sharing uses the Web Share API if file sharing is supported, otherwise downloads.
- Native: save to app Documents or share a temporary Cache file through the native share sheet. Android 10 and older may request legacy storage permission for Documents; denial is surfaced and sharing remains an alternative.
- iOS file-sharing configuration and the Filesystem privacy manifest are included.
- The user chooses any external destination; LAAG does not upload reports itself.

## Folder structure

```text
src/
  components/      Layout, shared form helpers, shadcn/ui primitives
  features/        home, trips, participants, expenses, budgets,
                   balances, settlements, reports, insights, settings
  domain/          Money parsing, splits, balances, validation
  database/        StorageAdapter and Dexie schema/implementation
  repositories/    Validated transactional persistence
  services/        Application workflows, files, PDF reports
  stores/          Zustand application state
  hooks/           Trip-specific derived data
  types/           Zod schemas and inferred TypeScript models
  tests/           Test setup and shared fixtures
e2e/               Playwright user workflows
scripts/           Reproducible logo/icon/splash generation
public/            Supplied logo, PWA icons, bundled PDF font/license
assets/            Native artwork source
android/           Capacitor Android project
ios/               Capacitor iOS project with Swift Package Manager
```

## Dependencies

- React, TypeScript, Vite, Tailwind CSS, shadcn/ui/Radix, Lucide.
- React Router (hash routing works in native bundles and static hosting).
- Zustand, Dexie, Zod, jsPDF.
- Capacitor core, Android/iOS, Filesystem, Share.
- Vite PWA/Workbox and locally bundled Inter.
- Vitest, React Testing Library, fake-indexeddb, Playwright, Oxlint.
- Sharp is build-time-only tooling for icon/splash generation.

Workbox's transitive `glob` dependency is overridden to a patched release. Production build and offline browser tests must remain part of dependency upgrade validation.

## Testing

```powershell
npm test
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
npm audit
```

Playwright starts and stops its own production preview server on port 4173. Stop any existing server on that port before running it.

Coverage focuses on:

- Exact rounding, custom/percentage/weighted splits, exclusions, and multi-payer balances.
- Large safe integers, precision validation, and invalid split rejection.
- Pending/partial/full payments and payment-adjusted recommendations.
- Exact budget warning thresholds.
- IndexedDB persistence, concurrent connections, validation, and failed-write protection.
- Backup round trips, conflicting merge rejection, and restoration.
- Complete and individual report contents.
- Real multipage PDF generation and native file-service permission/sharing behavior (plugins simulated in unit tests).
- Accessible expense form behavior.
- Desktop/mobile Chromium workflows: trip creation, participants, expense recording, settlements, PDF downloads, offline reload, and backup restoration.

Browser emulation is not native device certification. Before release, also test iOS Safari/WebKit, real Android/iOS storage retention, background/resume behavior, safe areas, native file pickers, sharing, and large trips.

## Android

Install Android Studio, Android SDK **36**, and the JDK required by Capacitor 8 (JDK **21**). Configure `JAVA_HOME` and the SDK location through Android Studio or your local `android/local.properties` (not committed).

The native project is already generated:

```powershell
npm run mobile:assets
npm run mobile:sync
npm run mobile:android
```

Use Android Studio to sync Gradle and run on an emulator/device. An unsigned/debug build can also be created after configuring your SDK:

```powershell
Push-Location android
.\gradlew.bat assembleDebug
Pop-Location
```

For production, use Android Studio -> Build -> Generate Signed App Bundle/APK. Configure your own application ID, release signing key, version codes, store listing, and privacy declarations. Do not commit signing keys.

Android automatic cloud backup is disabled; explicit LAAG JSON backups remain available.

## iOS

Building/signing requires **macOS and Xcode**, an appropriate iOS SDK, and an Apple developer team for device/distribution signing. The generated project uses Swift Package Manager.

On the Mac:

```text
npm ci
npm run mobile:assets
npm run mobile:sync
npm run mobile:ios
```

Select the App target, configure your bundle ID and signing team, resolve packages, then run on a simulator/device. For production, use Product -> Archive and distribute through Organizer/App Store Connect.

The project includes the file timestamp privacy reason required by Capacitor Filesystem. Recheck required-reason declarations when changing plugins.

## Browser deployment

Run `npm run build` and serve `dist` from a static HTTPS host. No backend is needed. Hash routing avoids server-side route fallback configuration. This configuration assumes deployment at the origin root, not a nested URL subdirectory.

Do not serve the build by opening the HTML file directly. Service workers require a proper secure origin.

## Development roadmap and recap

1. **Foundation:** React/TypeScript/Vite, strongly typed feature boundaries, shadcn controls, mobile layouts and navigation.
2. **Offline/mobile:** replaceable adapter, Dexie transactions, PWA caching, Android/iOS project generation.
3. **Trips:** lifecycle management and metadata.
4. **Participants:** complete organizer-managed crew and safe history preservation.
5. **Expenses:** multiple contributors, four split methods, searchable/filterable history.
6. **Financial engine:** independent integer calculations, deterministic rounding, recommendations and tests.
7. **Budgets:** utilization, category summaries, individual spending and threshold warnings.
8. **Settlements:** explicitly tracked obligations and real partial/full payment history.
9. **Reports:** complete and individual locally generated, paginated PDFs.
10. **Recovery:** validated JSON export/merge/replace with recovery safeguards.
11. **QA:** unit, repository, UI, browser and offline checks.
12. **Packaging:** supplied-logo assets, native projects, sharing/file configuration and release instructions.

### Verified development results

- Production TypeScript/Vite/PWA build: passed.
- Vitest: **26 tests passed**, including financial calculations, storage, forms, PDF pagination, and simulated native file operations.
- Playwright: **6 scenarios passed** across mobile and desktop Chromium, including offline PDF generation and recovery safeguards.
- Oxlint and Git whitespace checks: passed.
- Dependency audit: **0 vulnerabilities**.
- Capacitor Android/iOS generation and final synchronization: passed.
- iOS launcher artwork: verified at 1024 x 1024 with no alpha channel.
- Desktop and responsive home screens: visually inspected.

The build emits a non-blocking bundle-size advisory for the main application chunk (approximately 192 KB gzipped). PDF code loads separately, and both chunks are precached for offline use.

Android SDK/JDK and macOS/Xcode are unavailable in the development environment used for this implementation. Consequently, native compilation, signed binaries, physical-device persistence, and real share-sheet behavior are not certified here.

**Release boundary:** source implementation and native packaging are provided; a signed APK/AAB or IPA is not generated by the web build. Physical-device testing, Android SDK compilation, Xcode compilation, signing, and store submission must be completed in the appropriate native toolchains before calling a release production-certified.