# Somali Subtitle Toolkit

**Version 1.0.0** · A browser-based workspace for creating, editing, checking, and exporting Somali and English subtitles.

Somali Subtitle Toolkit is a lightweight, open-source subtitle editor built with plain HTML, CSS, and JavaScript. It runs in a modern browser; subtitle files and local video previews are processed on your device.

## Features

- Import and export SubRip (`.srt`) subtitle files.
- Add, edit, delete, sort, search, replace, and renumber subtitle entries.
- Adjust subtitle timing and shift multiple entries.
- Preview subtitles over a locally selected video.
- Navigate and edit subtitle timing on a visual timeline.
- Configure subtitle appearance for preview, including font, size, color, background, outline, alignment, and vertical position.
- Run subtitle quality checks for timestamp errors, overlaps, empty entries, line length, line count, reading speed, minimum duration, and repeated text.
- Undo and redo recent subtitle edits.
- Recover work with browser-local autosave.
- Save and reopen editable project files in JSON format.

## Run locally

1. Download or clone this repository.
2. Keep `index.html`, `style.css`, and `script.js` in the same folder.
3. Open `index.html` in a current version of Chrome, Firefox, Edge, or another modern browser.
4. Import an `.srt` file or start adding subtitles.
5. To preview a video, select a video file from your device in the app.

No build step, package manager, account, or API key is required.

## Privacy and data handling

The app is designed to run in the browser. Local video preview uses a file selected from your device; the app does not need to upload that video to a server. Autosave uses the browser's `localStorage` and stays within the same browser profile and site origin. Clearing browser data, changing browsers/devices, or using private browsing can remove or prevent access to autosaved work. Export project JSON files regularly if the work matters.

## Project files and SRT limitations

- **Save Project** creates a JSON file containing editable project data such as subtitle text and timing, supported style settings, quality-check settings, and timeline zoom.
- A project JSON file does **not** embed the video file. Select the video again after reopening a project.
- Undo/redo history is temporary and does not survive a page reload.
- SRT stores subtitle text and timing, not the visual styling shown in the preview. Exported SRT files therefore do not preserve font, color, outline, or position settings.

## Compatibility notes

Video playback depends on the codecs supported by the browser and operating system. A video file may fail to preview even if it plays in a desktop media player. If that happens, try a browser-supported MP4 file encoded with H.264 video and AAC audio. This is a compatibility suggestion, not a conversion feature provided by the toolkit.

## Quality-check guidance

Quality-check thresholds are configurable guidelines, not universal subtitle standards. Reading-speed expectations and line-length limits can vary by platform, audience, language, and delivery specification. Review flagged entries in context rather than treating every warning as an automatic error.

## Keyboard shortcuts

- `Ctrl + Z`: Undo (when focus is not inside a text-editing field).
- `Ctrl + Y` or `Ctrl + Shift + Z`: Redo (when focus is not inside a text-editing field).
- Use the app's visible shortcut hints for playback and subtitle navigation.

Shortcut behavior can vary by operating system and browser.

## Deploy with GitHub Pages

1. Create a public GitHub repository named `somali-subtitle-toolkit` (or another name you choose).
2. Add `index.html`, `style.css`, `script.js`, this README, and the other project documents to the repository root.
3. Push the files to the repository's default branch.
4. In the repository, open **Settings → Pages**.
5. Under **Build and deployment**, choose **Deploy from a branch**.
6. Select the default branch and the `/ (root)` folder, then save.
7. Wait for GitHub Pages to publish the site and open the URL shown in the Pages settings.

The exact GitHub interface may change. Re-test the published app after every release; local success does not guarantee that the hosted version works correctly.

## Contributing

Bug reports, usability feedback, documentation improvements, and code contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting a change. Please include clear reproduction steps for bugs and test the existing core workflows before proposing changes.

## Roadmap

The next priorities should be driven by feedback from people who actually subtitle Somali-language videos. Potential areas include better SRT edge-case handling, accessibility, localization, and more robust project recovery. Features should be added when they solve demonstrated user problems.

## License

Released under the [MIT License](LICENSE).
