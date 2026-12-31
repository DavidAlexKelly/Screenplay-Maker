# Screenplay Maker

A desk for planning and writing films: scenes on a board, a script for each scene, characters, places and notes, and a timeline that moves when anything changes.

## What it does

- **Board**: every scene as a card, grouped by act. Drag to reorder.
- **Scenes**: script, length, story time, place and people. Write in plain text, or read it in the **Formatted view**, with a colour for each character and separate styles for description and action.
- **Timeline**: screen time and story time. Change one scene's length and everything after it moves. It warns when a character could not travel between two scenes in time.
- **Characters, places and notes**: photo galleries with a main photo, and links to every scene they appear in.
- **Films**: keep several, duplicate them, and restore from backups.
- **Import a script**: PDF, Fountain or plain text, split into scenes, characters and places. Files are read in the browser and never uploaded.
- **Works on phones**: sections along the bottom, one part of a page at a time, scenes that drag by their handle, and character names above the keyboard while you write.
- **Export**: Fountain, Markdown, and a JSON backup that includes photos.

## Develop

Needs Node 20.19 or later.

```sh
npm install
npm run dev        # http://localhost:5173/screenplaymaker/
npm test
npm run lint
npm run typecheck
npm run format
```

## Layout

| Folder                        | Contents                                                              |
| ----------------------------- | --------------------------------------------------------------------- |
| `src/lib`                     | Plain functions: script parsing, timeline, importer, exports, backups |
| `src/storage`                 | Where films are kept, and undo                                        |
| `src/components`, `src/views` | The interface                                                         |
| `tests`                       | Unit tests for `lib` and `storage`                                    |

## Two builds

| Command                  | Output                  | Runs                                    |
| ------------------------ | ----------------------- | --------------------------------------- |
| `npm run build`          | `dist/screenplaymaker/` | As a website, under `/screenplaymaker/` |
| `npm run build:artifact` | `dist-artifact/`        | As an artifact inside Claude            |

The website path is set by `BASE` in `vite.config.ts`. Change `vercel.json` with it.

## Where films are stored

There is no server. The website keeps films and photos in the visitor's own browser (IndexedDB), so they do not follow you to another browser or device, and clearing site data removes them. **Download backup** on the Full script page saves everything to a file. **Films → New film from backup** brings it back, and also moves a film between the Claude version and the website.

## Deploy

Vercel builds every push to `main`. The site at davidzarragakelly.com forwards `/screenplaymaker` to this project.

## Credits

The sample script is Shakespeare's _Macbeth_, which is in the public domain.
