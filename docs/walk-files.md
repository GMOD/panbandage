# Walk files

- **In:** a pangenome graph as GFA, indexed by
  [gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix) `--walks`
- **Out:** one region of the graph in the browser, with each haplotype's walk
  through it

[gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix) `--walks` indexes every
haplotype's path by reference position. A cut reads the part of the file under
the window and needs no haplotype index. The screenshots cut the KIV-2 repeat in
_LPA_ from the hosted HPRC release 2 walk file.

## 1. Index the graph

```console
gfa-to-tabix graph.gfa --walks --refs GRCh38 -o graph
```

- The run writes `graph.GRCh38.walks.gz` and its directory
  `graph.GRCh38.walks.gz.idx`
- panbandage needs walk format 8, from gfa-to-tabix 5.0 or later, and asks for a
  rebuild of an older file
- A graph shipped as `.gbz` converts first:
  `vg convert -f graph.gbz > graph.gfa`

## 2. Host both files

- Put the `.walks.gz` and its `.idx` side by side under one url
- The server must answer range requests and send `Access-Control-Allow-Origin`,
  as S3 does
- panbandage fetches the part under the region by range request, so the 1.5 GB
  HPRC file opens without a download

## 3. Paste the url into Open

Choose File → **Open…**:

![The File menu with Open at the top](../img/tutorial/file_menu.png)

Paste the `.walks.gz` url under **From a url** and press **Open**:

![The Open dialog with a walk file url pasted](../img/tutorial/open_url.png)

## 4. Choose the region and haplotypes

panbandage recognises the `.walks.gz` name and opens the cut dialog. Once it
reads the file's header, the dialog lists the reference samples under the walk
file field.

![The cut dialog filled in for chr6:160,614,798-160,647,758 and four HPRC samples](../img/tutorial/cut_dialog.png)

- **Reference sample:** leave empty to use the file's first, here GRCh38
- **Region:** 1-based and closed, on the reference, as JBrowse writes it
- **Haplotypes:** sample names, comma separated; empty keeps every one

**Cut** draws the region. Where the region holds too many nodes, the error
message gives a window size that fits.

## 5. Read the graph

![The KIV-2 cut drawn force-directed, coloured by GRCh38 position](../img/tutorial/cut_graph.png)

- Colour runs along the GRCh38 path, red to purple; dark grey nodes are sequence
  not on that path
- Gold rings mark RefSeq exons, read for the reference genome panbandage matched
- The dark grey loops lie off the GRCh38 path: KIV-2 copies GRCh38 lacks
- All four samples are read in full here.
  [Length-only haplotypes](#length-only-haplotypes) covers a region where some
  are not

## 6. Compare the haplotypes

Under Layout → **Walk rows**, panbandage draws each walk as a bar as long as the
haplotype's bp:

![Walk rows for GRCh38 and eight HPRC haplotypes across LPA](../img/tutorial/cut_rows.png)

- Coloured stretches follow the reference; dark stretches are sequence GRCh38
  lacks
- The label after each bar gives the walk's length and its difference from the
  reference: HG00133#1 runs about 116 kb longer than GRCh38's 33 kb
- A haplotype with no step in the window has no walk in the cut. The file's
  departure records name where it leaves the reference and where it rejoins, and
  panbandage draws a hairline under that stretch of the reference's bar, read as
  `no step on GRCh38 across 54 kb · 120 kb of its own`
- `placement choice` after a readout marks a departure with an end on a node
  GRCh38 passes more than once, as in a collapsed repeat: which pass the walk
  takes there is the file writer's choice
- [The user guide](guide.md#highlighting-haplotypes) covers highlighting walks
  and panels

## 7. Share the cut

The address holds the whole cut in its spec, so File → **Copy link** shares it:

```json
{
  "data": {
    "url": "https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-f8.GRCh38.walks.gz",
    "format": { "type": "walks" },
    "region": "chr6:160614797-160647758",
    "haplotypes": ["HG00097", "HG00133", "HG01123", "HG02055"]
  },
  "layout": { "mode": "walkrows" }
}
```

A link to your own file holds its url. [The user guide](guide.md#links) lists
what else a spec states.

## Length-only haplotypes

Where haplotypes carry long extra sequence, such as a repeat array, a region can
be too large to read whole. The viewer reads as many haplotypes in full as it
can and draws the rest of that sequence as hollow marks that show only its
length. Load HG00133#1 in full reads one.

![A hollow mark selected in the KIV-2 cut, with its details and the key's count](../img/tutorial/length_only.png)

The figure opens the same four samples with `"unabridged": "none"`, so each
extra KIV-2 copy is a hollow mark. By default all four are read in full.

- **The key** has a row for the mark, `length only: sequence not read yet`, and
  under it how many haplotypes have one, such as `4 of 8 haplotypes`. A region
  read whole shows neither
- **Hovering a hollow mark** names its haplotype and the length it stands for.
  Clicking selects it, and its details offer **Load HG00133#1 in full**, which
  reads every walk of that haplotype in the region
- **Haplotypes → Length only** lists every haplotype drawn that way, each with
  its load, under **Load all 4 in full**
- **A loaded haplotype** joins **Always read in full:** in the key. The list
  stays as you open other regions and travels in a copied link. The × after a
  name takes it off, and the × after `every haplotype` goes back to as many as
  fit
- **Loading one can leave less room for others.** The page then says how many
  other haplotypes are length only now
- **A haplotype left out to make room for the others** keys as
  `length only: not read, to make room for the others`, and offers its Load like
  one not read yet: read alone it may fit. Its Load names it before the
  haplotypes already in the list, so it is the one read and another gives way.
  Once the list names it and it still has no room, its Load is replaced by
  `HG00133#1 was not read here, to make room for the others`, over
  `Read fewer haplotypes in full to read it.`, and the list shows
  `HG00133#1 (no room beside the others)`
- **A Load while every haplotype is asked for** puts that haplotype in the place
  of `every haplotype`: it is read for certain, then as many others as fit
- **A haplotype too large to read in the region** stays hollow, and everything
  else stays as it was. Its Load is replaced by
  `HG00133#1 is too large to read here`, with what would read it on the line
  under: a region of a stated size, or fewer haplotypes. The list shows
  `HG00133#1 (too large here)`, and the key says the same for every haplotype
  asked for that stayed hollow
- **A name in the list that matches no haplotype,** such as a misspelt sample in
  a link, shows as `HG0013 (no match here)`, and the key says how to name one.
  The × takes it off like any other
- **A highlighted haplotype** is read in full while it is highlighted, where it
  fits, and does not join the list. Where the link reads none in full, it is the
  only one read
- **Reading in full stops at the draw limit:** panbandage reads no more
  haplotypes in full once the region holds the 40,000 nodes and hollow marks it
  draws without asking, or the count a link's `data.limits.nodes` states. A
  region whose hollow marks alone are over that count is cut again with every
  haplotype that fits read in full, since that can take fewer nodes, and drawn
  if it is within the count; otherwise the page asks before it draws it
- `data.unabridged` in a link states the choice:

| Value                    | Reads in full                                     |
| ------------------------ | ------------------------------------------------- |
| `"auto"`, the default    | As many haplotypes as fit                         |
| `["HG002", "HG00133#1"]` | Those first, then as many others as fit           |
| `{ "only": ["HG002"] }`  | Those and no others; a load adds to the list      |
| `"all"`                  | Every haplotype                                   |
| `"none"`                 | None, but for a haplotype while it is highlighted |

A load where the link reads none, or a list and no others, reads that haplotype
and still no others: the link then states `{ "only": [...] }`, and goes back to
`"none"` when the last name comes off. A load adds its haplotype after the names
a list holds, or before them where it was left out to make room for them, and
under `"all"` it becomes the list. After **Draw anyway** on a region over the
draw limit, the page reads the region as a load from that drawing would, so a
haplotype the limit alone kept length only is read.

A name is a sample (`HG002`), a haplotype (`HG002#1`) or a full name
(`HG002#1#chr6`).

gfa-to-tabix's
[walks-format.md](https://github.com/GMOD/gfa-to-tabix/blob/main/docs/walks-format.md)
says how the file stores this sequence.

## Links drawn

- A cut draws the links its shown haplotypes walk
- Haplotypes → **Links drawn** → **Taken by any haplotype between the nodes
  shown** cuts again and adds the links other haplotypes of the file take
  between those nodes. With link thickness by walks they key as `0 walks`
- `links=between` in the address holds the choice. The JBrowse graph plugin and
  ggbandage have the same setting, with the same default

[@gmod/gfa-tabix](https://github.com/GMOD/gfa-tabix-js) reads the files.
