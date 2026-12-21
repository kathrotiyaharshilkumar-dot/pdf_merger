# MergePDF — Web & Android PDF Merger

**MergePDF** is a fast, privacy-first PDF merging application available as both a **Web App** and a native **Android App** (built with Capacitor from the same codebase and algorithms). All PDF reading, sorting, and merging runs 100% locally on your browser or Android phone—no server uploads or internet connection required.

---

## Features

- **Up to 300 PDFs per Batch:** Drag and drop (Web) or select multiple PDF files from your device (Web & Android). Non-PDF files are automatically ignored.
- **9 Built-in Sorting Algorithms:**
  1. **Custom Numeric (Default)** — Sorts by the first number found in each filename, placing unnumbered files last, with natural filename tiebreaking.
  2. **Natural Name (A - Z)** — Alphanumeric natural ascending order (e.g., `Ch 2` before `Ch 10`).
  3. **Natural Name (Z - A)** — Alphanumeric natural descending order.
  4. **Custom Numeric (High - Low)** — Highest leading filename number first; unnumbered files last.
  5. **Date Modified (Oldest First)** — Sorts by `lastModified` timestamp ascending.
  6. **Date Modified (Newest First)** — Sorts by `lastModified` timestamp descending.
  7. **File Size (Smallest First)** — Smallest files first.
  8. **File Size (Largest First)** — Largest files first.
  9. **Reverse Current Order** — Reverses the current list order.
- **Flexible Reordering & Queue Controls:**
  - Drag and drop on desktop or touch-drag via the grip handle on Android.
  - One-tap **Move Up / Move Down** buttons or direct `Pos:` numeric input on every card.
  - **Custom Page Ranges per PDF** (e.g., `1-3, 5` or leave blank for `All`).
  - **Live Filename Filter**, **Dedupe** (remove duplicate PDFs by name + size), **+ Add PDFs**, and **Clear All**.
- **Custom Output Name, Progress & Direct Downloads:**
  - Name your output PDF before merging (`.pdf` appended automatically).
  - Live progress bar showing file count and percentage (`pdf-lib`), with error alerts for corrupted or encrypted PDFs.
  - **Website:** Automatically downloads your named PDF to Browser Downloads.
  - **Android App:** Saves your timestamped PDF **directly to Phone Downloads** (`MediaStore.Downloads` on Android 10+ / `Download/` on Android 8–9), with an optional **Share / Open** button and **Recent Merges (This Session)** history list.

---

## Tech Stack

- **Web Frontend:** React 19, Vite 8
- **PDF Engine:** `pdf-lib`
- **Drag & Drop / Touch Reordering:** `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`
- **Icons:** `lucide-react`
- **Android Runtime & Plugins:** Capacitor 9 (`@capacitor/core`, `@capacitor/android`, `@capacitor/filesystem`, `@capacitor/share`)
- **Testing & Linting:** Vitest, React Testing Library, jsdom, ESLint

---

## Running the Website (Web App)

### Prerequisites
- Node.js (v18+ recommended) and `npm`

### Commands
```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build production website into dist/
npm run build

# Preview production build locally
npm run preview
```

---

## Building & Installing the Android App

### Prerequisites (Android)
- Node.js and `npm`
- Java JDK 21
- Android SDK (`platforms` + `platform-tools` / `adb`)
- Android phone with **Developer Options → USB debugging** enabled (for direct installation)

### Option A: One-Click Windows Scripts (Recommended)

1. **Download all Web, Capacitor, and Gradle/Android dependencies:**
   Run or double-click:
   ```bat
   1-download-dependencies.bat
   ```
   This installs `npm` packages, builds `dist/`, configures `android/local.properties` (if Android SDK is in `%LOCALAPPDATA%\Android\Sdk`), syncs Capacitor, and resolves all Gradle dependencies.

2. **Build APK and install directly onto your connected phone:**
   Connect your phone via USB (with USB debugging allowed), then run or double-click:
   ```bat
   2-install-on-phone.bat
   ```
   This builds the latest web bundle, copies it to `android/`, compiles `android/app/build/outputs/apk/debug/app-debug.apk`, installs it via `adb install -r`, and launches **MergePDF** (`com.harshil.pdfmerger/.MainActivity`).

### Option B: Manual Commands

```bash
# Build web app and sync to Android project
npm run android:sync

# Open in Android Studio
npm run android:open
```

Or build and install the debug APK from the terminal:
```powershell
cd android
.\gradlew.bat assembleDebug
adb install -r "app\build\outputs\apk\debug\app-debug.apk"
```

---

## Testing & Linting

```bash
# Run automated unit and UI tests (sorting algorithms, 300-PDF merge, error handling, UI flows)
npm test

# Run ESLint
npm run lint
```

---

## Project Structure

```text
├── 1-download-dependencies.bat   # Script 1: Install npm, Capacitor & Gradle dependencies
├── 2-install-on-phone.bat        # Script 2: Build APK & install/launch on USB phone
├── capacitor.config.json         # Capacitor app config (com.harshil.pdfmerger)
├── android/                      # Native Android project (Gradle, MainActivity & DownloadsSaverPlugin)
├── src/
│   ├── App.jsx                   # Main UI, 300-PDF queue, touch/mouse DnD & sort modal
│   ├── App.css                   # Glassmorphic responsive styles (Web & Android)
│   ├── components/
│   │   └── SortableFileItem.jsx  # File card with drag handle, size, Pos input & remove
│   └── utils/
│       ├── pdfMerger.js          # pdf-lib merge engine + Web download / Android save & share
│       └── pdfSorter.js          # Custom Numeric (Option 1) + 8 sorting algorithms
└── package.json
```


Or build and install the debug APK from the terminal:
```powershell
cd android
.\gradlew.bat assembleDebug
adb install -r "app\build\outputs\apk\debug\app-debug.apk"
```

---

## Testing & Linting

```bash
# Run automated unit and UI tests (sorting algorithms, 300-PDF merge, error handling, UI flows)
npm test

# Run ESLint
npm run lint
```

---

## Project Structure

```text
├── 1-download-dependencies.bat   # Script 1: Install npm, Capacitor & Gradle dependencies
├── 2-install-on-phone.bat        # Script 2: Build APK & install/launch on USB phone
├── capacitor.config.json         # Capacitor app config (com.harshil.pdfmerger)
├── android/                      # Native Android project (Gradle, MainActivity & DownloadsSaverPlugin)
├── src/
│   ├── App.jsx                   # Main UI, 300-PDF queue, touch/mouse DnD & sort modal
│   ├── App.css                   # Glassmorphic responsive styles (Web & Android)
│   ├── components/
│   │   └── SortableFileItem.jsx  # File card with drag handle, size, Pos input & remove
│   └── utils/
│       ├── pdfMerger.js          # pdf-lib merge engine + Web download / Android save & share
│       └── pdfSorter.js          # Custom Numeric (Option 1) + 8 sorting algorithms
└── package.json
```