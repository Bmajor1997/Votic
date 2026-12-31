# Minimal document previews

## Color belongs to the document

Each document has its own color, the same everywhere it appears: Amber, Green, Violet, Coral, Sky, Pink, Lime or Aqua. It
is worked out from the document's id, so it needs no stored data and is the same after a restart or a restored backup. The
colors are in `apps/mobile/src/design/documentColors.ts`. Text and icons on them are dark ink (#0D1530), never white. The
file type is written in words next to the title. Quick Notes is a notebook, not a document, so its card is plain: white, or
navy in dark mode.

Why: many libraries hold mostly one file type, so coloring by type made every card look alike. A color of its own lets
someone with low vision find a document at a glance, and the type is still there in words. Color is never the only sign.

Home uses these colors, for the document to continue and for the covers on the shelf. A cover shows the title and the time
left, not a page of small text; screen readers also hear the file type. The other screens move one at a time. Until a
screen has moved, its cards keep the format colors below.

## Format colors

Small file-type icons, such as those in the import list, keep a color for each supported format. PDF remains red; TXT remains gray. `.jpg`/`.jpeg` and `.htm`/`.html` are aliases, not separate formats. Legacy `.doc` remains display-only.

![Format colors](minimal-format-colors.png)

| Format | Accent | Ink on white paper |
| --- | --- | --- |
| PDF | #E77B7B | #853F3F |
| TXT | #A6ADB8 | #515965 |
| MD | #657F91 | #3C5365 |
| DOCX | #5289E2 | #28529A |
| PPT | #EA923D | #85470F |
| PPTX | #CCAD32 | #6E5910 |
| EPUB | #AC82DE | #65408F |
| RTF | #DB78AD | #8A365E |
| ODT | #43B19F | #216657 |
| HTML | #43B7D0 | #195B70 |
| JPEG | #57A963 | #31663B |
| PNG | #94AD3D | #53641C |
| WEBP | #7786E0 | #3F4998 |
| HEIC | #B88355 | #744924 |
| HEIF | #AF6B9E | #753C67 |

White document paper and dark body text stay the same in both app themes. At small list sizes the extension remains visible without miniature body text. Color is an additional cue, not a substitute for the label.

This change implements the minimal frame around the existing retained content, explicitly labeled “Text excerpt · reflowed”. It removes decorative folds/spines and uses an honest empty-preview fallback. Local first-page and image-thumbnail generation and account-scoped caching remain separate implementation work described in the earlier design review. No new file retention, preview uploads, services or billing are introduced.

Validation: TypeScript, changed-file ESLint, 68 file-identity tests and targeted component suites. Reference swatches are generated from the implementation palette, not emulator screenshots.
