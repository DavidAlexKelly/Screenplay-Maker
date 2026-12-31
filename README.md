# Screenplay Maker

A screenwriting workspace for planning and writing films. The app calls itself "Story desk".

## What it does

- **Films:** create, duplicate, import and delete separate films
- **Beat sheet:** scene cards coloured by interior or exterior, day or night. Drag to reorder, or park a scene without losing it
- **Scenes:** a script editor with a plain page view and a colour-coded formatted view
- **Timeline:** screen time and story time, both recalculated when scenes move or change length, with a rough check that characters have time to travel
- **Characters, places and story notes:** linked to scenes, with photos and galleries
- **Import:** PDF (with selectable text), Fountain, plain text or pasted script
- **Export:** Fountain script, Markdown beat sheet and JSON backup

## Run it

There is no build step. Serve the folder and open it in a browser:

```sh
python3 -m http.server 8000
```

Then go to http://localhost:8000. Opening `index.html` directly mostly works, but the Macbeth sample needs a server. An internet connection is needed for React, htm, pdf.js and the fonts, which load from public CDNs.

## Where data is saved

The app was built to run as a Claude artifact, and uses Claude's storage there. Anywhere else it falls back:

| | As a Claude artifact | On its own |
|---|---|---|
| Films and scripts | Artifact database | This browser's localStorage |
| Image uploads | Artifact file store | Not available |
| Exports | Download | Copied to the clipboard |

On its own, clearing the browser's data deletes your films, so take backups from **Full script**.

## Files

| File | Job |
|---|---|
| `model.js` | Timing, script parsing and exports. No interface code |
| `store.js` | Saving, undo and retry for one film |
| `films.js` | The list of films |
| `import.js` | Script importer |
| `formatted.js` | Colour-coded script view |
| `photos.js` | Images and galleries |
| `app.js` | The rest of the interface |
| `macbeth.fountain` | Sample script: Shakespeare's public-domain text, with INT. and EXT. headings added |
