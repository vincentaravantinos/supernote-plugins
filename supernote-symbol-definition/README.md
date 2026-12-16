# TermDefinition

A Supernote plugin for handwritten notes: mark a word, phrase, or
math/code notation as a **term**, insert references to it anywhere else
in the note, jump back to it with a tap, and change its ink whenever you
like: every reference updates with it.

There is no text recognition: a term is your own handwriting. Terms
belong to the note they were defined in.

## Installing

1. Download [term_definition.snplg](https://github.com/vincentaravantinos/supernote-plugins/releases/download/supernote-symbol-definition-v1.0.2/term_definition.snplg).
2. Copy it to the `MyStyle` folder on the device.
3. On the device: **Settings → Apps → Plugins → Add Plugin**, pick the
   file, **Install**.

The plugin needs permission to read, edit, and delete content in your
notes. It asks the first time it needs it.

## Using it

The plugin adds two buttons:

- **Term Operations**, in the lasso toolbar, for everything that starts
  from a selection. If only one thing fits your selection, it happens
  right away; otherwise you choose from a short list.
- **Terms**, in the toolbar, opens the list of the note's terms.

### Define a term
Lasso some handwriting and press **Term Operations**. A ≝ marker appears
to its right and a line below it, and the term joins the Terms list.
Leave a little room on the right: if the ≝ doesn't fit on the page, the
plugin asks you to move the ink further left.

### Insert a reference
Press **Terms** and tap a term. A copy of its ink, underlined, appears in
the middle of the current page; lasso it to move it where you want. You
can also copy and paste an existing reference.

### Go to a term
Tap a reference with your finger. The note opens the term's page and
spotlights the term. Tap anywhere to dismiss the spotlight. Tapping a
term's own ink spotlights it too.

### Redefine a term
Lasso the term's ≝ together with the new ink, press **Term Operations**
and choose **Redefine term**. Include any old strokes you want to keep,
or erase the old ink first. To shrink a term, lasso only the strokes to
keep and choose **Redefine (keep only selected strokes)**.

Every reference in the note changes to match. This can take a while if
there are many.

### Attach a definition
Lasso the term's ≝ together with the ink that explains it, press **Term
Operations** and choose **Assign definition**. The spotlight then shows
the term and its definition together.

To remove it, lasso the ≝, press **Term Operations** and choose **Detach
definition**. The ink stays on the page as ordinary writing.

### Find usages
Lasso a term, press **Term Operations** and choose **Find usages** to
list every reference to it. Tap an entry to go there. **Refresh** scans
the note again.

### Orphaned references
If you erase a term, its references become orphaned. Tapping one tells
you that the term no longer exists and puts a ⚠ next to it.

- To find them all, press **Terms**, then **Find orphans**. Every
  orphaned reference gets a ⚠, and a list shows them grouped by term.
- To bring the term back, lasso one of its references, press **Term
  Operations** and confirm. The term is recreated in the middle of the
  page from that reference's ink, and its references work again. A
  definition it had is not restored.

### Moving things around
You can cut and paste a term to another page, or insert and delete
pages. References find their term again when you tap them.

### When something looks wrong
Press **Terms**, then **Repair terms**. It checks the whole note, gives
references their link back, and restores missing previews in the Terms
list. If that doesn't help, deactivate and reactivate the plugin in
Settings.

## Copied or renamed notes

The plugin keeps its record of a note's terms outside the note. After you
copy or rename a note, **press Terms once before tapping any reference**.
The plugin finds the terms again and tells you how many it recovered.

If you tap a reference first, the plugin says that its term no longer
exists and adds a ⚠, although the term is still there. Press **Terms** to
recover the terms, then erase the ⚠ by hand.

## Known limitations

- Operations that go through the whole note can be slow on long notes.
- Only handwriting can be a term, not text boxes, pictures or shapes.
- If you copy and paste a term itself, delete all but one copy before
  redefining it, assigning a definition or finding its usages.
- Rarely, pressing **Terms** in a new, empty note shows nothing. Press it
  again.
- Rarely, the pen stops writing after a spotlight or a pop-up. Deactivate
  and reactivate the plugin, or restart the device.

---

## For developers

See `SPEC.md` for the behaviour specification and `CLAUDE.md` for the
development processes. Build from the repository root with
`scripts/build-branch.sh supernote-symbol-definition`.
