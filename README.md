# geeWrite

A word processor that opens, edits and saves Word (`.docx`) documents, built with Electron.

- Real pages with headers, footers, page numbers, margins and page breaks
- Styles, headings, lists, tables, comments, table of contents
- Type `/` for a quick insert menu; Markdown shortcuts (`# `, `- `, `1. `, `**bold**`)
- Pictures, text boxes and shapes can be placed anywhere on the page: in line, wrapped, behind or in front of the text
- Export to PDF, HTML, Markdown and plain text

## Install

- Debian/Ubuntu: see [gee-apps](https://github.com/Mwixy/gee-apps) (`sudo apt install geewrite`)
- Windows: installer and zip on the [releases page](https://github.com/Mwixy/geeWrite/releases)

## Develop

```sh
npm install
npm start
npm run selftest -- input.docx output.docx   # import + export round trip
npm run dist          # Linux .deb and AppImage
npm run dist:win      # Windows installer and zip
```

MIT licensed.
