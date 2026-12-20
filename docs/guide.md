# User guide

This page covers the menus. The in-app Help → **User guide** lists the mouse,
touch and keyboard controls.

## Walks and the reference

- **Walks** are a GFA's P or W lines
- **The reference** comes from rGFA `SN`/`SO`/`SR` tags, or else from the first
  walk in the file. Haplotypes → **Reference haplotype** picks another walk, and
  genes then come from that walk's assembly

## Layouts

The Layout menu lists the layouts the open graph can draw and leaves out the
rest. The address holds the choice as `layout=`.

- **Force-directed**, for every graph, in two engines:
  - **FMMM**, the default: Bandage's own layout, OGDF's fast multipole
    multilevel method compiled to wasm
  - **Stress:** draws the reference straight and places each variant against it:
    an allele as a lens, a repeat loop as a ring, a deletion as an arch. A
    component with no reference gets plain stress, by stochastic gradient
    descent
- **Anchored** (needs a reference): x at reference bp, one row per stable rank
- **Sample rows** (needs a reference and a segment off it): x at reference bp,
  one row per contributing assembly. Where an assembly has a deletion, its row
  is empty across the deleted span
- **Walk rows** (needs a reference and two or more walks): one bar per
  haplotype, x along that haplotype's own bp, blue where the walk follows the
  reference and purple off it, so a repeat expansion shows as a longer bar. When
  genes are loaded, each bar has boxes for that haplotype's genes
- **Ordered** (needs a reference): x in reference order, not bp, with each node
  as wide as the log of its length, so a SNP allele stays visible beside a 10 kb
  segment and a bubble is drawn as a lens shape
- **Tube map** (needs a walk): each walk as a coloured tube through boxed nodes,
  as [sequenceTubeMap](https://github.com/vgteam/sequenceTubeMap) does, with
  columns in node order and log-scaled node widths. No genes
- **Tube map on reference** (needs walks and a reference): the tube map with
  each column at the reference bp it covers

Haplotypes → **Bars under the graph** draws the walk rows beneath any layout
except walk rows and the tube maps.

View → **Node lengths** writes each node's bp on it, where there is room, in the
layouts that draw nodes. It is off by default. Two lengths are written either
way. A hollow mark, a [length-only](walk-files.md#length-only-haplotypes)
stretch of a haplotype, states its length on its loop, or stacked off the loop's
middle with a leader, longest first, where its whole label fits on the pane;
hollow marks whose middles lie closer together than a label is tall share one
length, the longest. A loop of nodes, where a walk leaves the reference and
comes back, writes its length along itself where it is drawn long enough to hold
it; a loop sharing half its bp with a longer one is drawn over it, and the
longer writes the span of both, such as `20.5–20.9 kb`. The key's row for hollow
marks counts those left without a length, and hovering it gives their lengths.

View → **Small sites** draws every node at any zoom. It is off by default: a
stretch off the reference or a skip drawn only a few pixels long at the current
zoom, its own nodes and links with the reference between where it attaches, is
left out and the reference runs straight through it. A length-only stretch is
measured by its bp at the reference's scale where that is shorter. Zooming in
draws each site again. Either way, a skip too short on screen to arch is drawn
as its plain link. A site left out is neither hovered, selected nor labelled;
finding a node there, or a link naming it, zooms in until it is drawn.

The key lists what the pane shows, the drawing under the key included, and
nothing else: a mark, an exon or a node thickness off the pane is not keyed. It
is read again once a pan or zoom comes to rest. A skip's row draws its arch
alone in the ink the drawing paints it, `skips part of GRCh38 chr6`; a line
end's row draws its tip leaving a node, `continues outside the region`. A plain
link has no row of its own.

### Layout settings

Layout → **Layout settings…** opens a dialog:

- **Node thickness** and **Width by depth**, for every layout. Width by depth is
  greyed out when every node has the same depth
- **Force-directed** settings, shown when the layout on screen comes from the
  force engine: **Engine**, **Quality** (Fastest to Best), **Bubble spread**,
  **Spacing** and **Component separation**
- **Bubble spread** sets how a node's bp becomes drawn length: Proportional
  (Bandage's scale), Open or Wide bubbles (a minimum length for every allele),
  or Compress lengths (long and short nodes pulled towards the mean)
- **Reset** restores the defaults
- A force setting lays the graph out again when its slider is released, and
  Layout → **Rerun layout** does so on demand

### Transforming the graph

The Layout menu's last switches change the graph before it is laid out, as
bandage-core's figure and the graph genome viewer do for the same spec:

- **Fold variants** folds alleles under a threshold into the reference, and a
  graph with walks into haplotype threads. **Auto** sets the threshold from the
  pane's width over the region; a tube map folds nothing where each column gets
  16 px, else under the smallest of 3, 10, 50 and 1000 bp that gives it, and its
  key says how many variants are hidden. Hovering a node or skip of a fold to
  threads names the variant it is drawn for, in the words the tube maps print:
  `300 bp in place of 100 bp, 1 haplotype`, `deletion 100 bp, 1 haplotype`
- **Merge unbranched chains** draws each run of nodes with no branch between as
  one node, named after its first
- **Unstrand** reads every walk forward and joins every link end to start, so
  two links that differ by strand alone are drawn as one

Finding a node a fold or a merge drew as part of another, or following a link
naming it, selects the node that draws it. The Haplotypes menu lists the walks
read, which a fold draws as threads. The switches are hidden inside a popped
bubble.

## Highlighting haplotypes

The Haplotypes menu highlights walks, and the rest of the graph fades to grey.

- A single highlighted walk is shaded light to dark along its length
- Several walks, with **None** selected, overlay in one drawing, each walk in a
  flat colour and a separate lane
- **A panel per walk** draws one panel per walk on a shared gradient, yellow at
  the start and red at the end
- **A row per sample** puts each sample in a row and each haplotype in a column
- **Colour highlighted…** picks what a lane shows and the palette. **Each pass
  through repeated nodes** splits a walk's lane into one thread per visit, names
  each pass beside its thread, and draws the walk along its own length under the
  drawing with each pass's stretches in its colour
- **Clear highlights** removes them

Panels share one view, so a pan, zoom or hover in one applies to all. Click a
panel's title to highlight that walk alone. `columns=` in a link sets how many
panels go across.

Through the LPA KIV-2 array, HG00097 has 22 kb more sequence than GRCh38 and
HG00133 has 116 kb more:

![GRCh38, HG00097 and HG00133 through the KIV-2 cut, side by side](../img/kiv2_facet.png)

The address holds the walks and the facet in its spec:

```json
{
  "data": {
    "url": "https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-f8.GRCh38.walks.gz",
    "format": { "type": "walks" },
    "region": "chr6:160614797-160647758",
    "haplotypes": ["HG00097", "HG00133"]
  },
  "walks": [{ "name": "GRCh38#0#chr6" }, { "name": "HG00133#1#CM090050.1" }],
  "facet": { "field": "walk", "columns": 2 }
}
```

## Genes

panbandage draws genes on the nodes of the graph's reference, so a bubble or a
loop can be read against the genes it lies in.

![An E. coli graph with a gene file opened: the hya operon's six genes outlined in gold, hyaB found by name, and the node under it listing them](../img/ecoli_own_genes.png)

### What genes add to a drawing

- **On the drawing,** a gold outline rings each reference node an exon overlaps,
  and the gene's name is written beside it on a pale backing, so gold marks
  exons alone. A gene the drawing holds only part of is named
  `TNXB (partly in view)`. Hovering a name gives the gene's span and strand. The
  last row of the key says which file or track the genes were read from, such as
  `exon, from NCBI RefSeq genes (hg38)`
- **In a node's hover and details,** panbandage lists the genes a reference node
  overlaps: up to three in the hover, and all of them under **Genes** in the
  details a click opens. For a gene of several exons the line says how many the
  node overlaps, `2 exons here`, or `intron here` where it overlaps none
- **Jump to a gene:** press `g`, type a gene's name and press Enter, and the
  drawing frames that gene. The name has to be a gene that is drawn, typed in
  full, in any letter case: `hyab` finds `hyaB` and `hya` finds nothing
- **On walk rows,** each haplotype's bar is boxed with genes from the annotation
  of that haplotype's own assembly (`HG00097#1`), where the hub has one. The
  JBrowse hub of the HPRC assemblies has one for every release 2 haplotype.
  Click a bar for a link to that span in JBrowse
- **Layouts:** genes are drawn in the force-directed, anchored, ordered and
  sample-row layouts and on walk rows. The tube maps draw none

View → **Genes** turns them off and on. The row is greyed, with the reason under
it, in a tube map and where panbandage has no genes to draw, and it is absent
for a graph with no reference.

### Genes for a reference panbandage recognises

- **Most graphs need no setup.** A graph's reference sample has a name such as
  `GRCh38#0#chr6`, and `chr6` exists in every human assembly. The page matches
  the sample to an assembly in its JBrowse hubs by name or alias, then reads
  that assembly's gene track for the region drawn
- **When nothing matches,** File → **Choose reference genome…** picks from the
  assemblies whose sequence names fit the reference, or searches every genome on
  genomes.jbrowse.org by name (`thale cress`), GenArk accession
  (`GCF_000005845.2`) or UCSC name (`mm39`). The browser remembers the choice
  for that sample; pick Automatic to forget it
- **An assembly with several gene tracks** adds a **Genes** list to that dialog,
  to pick which one is drawn
- **Site setup:** a deployer lists the hubs the page searches in `config.json`;
  see [developing.md](developing.md#gene-hubs)

### Your own gene file

File → **Open genes…** reads a gene file from your computer and draws its genes
on the graph that is open.

- **Formats:** GFF3, GTF or BED, plain or gzipped. A BED12 line's blocks are the
  gene's exons
- **Sequence names:** the file's first column has to name the reference's
  sequences as the graph does, `chr6` or `GRCh38#0#chr6`, and no assembly has to
  be chosen. A file with genes on other sequences is refused with a message that
  names them
- **The file takes the place of the gene track.** While it is open the drawing,
  the hover, the details and the jump by name use the file's genes alone, and
  the key names the file
- **The file stays while its graph is open.** Another region of the same walk
  file or database keeps it, and so does loading a haplotype in full: each new
  drawing shows the file's genes that fall in it. It goes when another graph is
  opened, when another gene file is opened in its place, or with File → **Close
  mine.gff3**, named after your file, which goes back to the gene track
- **A reload, or a link you share, goes back to the gene track,** since the file
  is on your computer and is not part of the link

### Worked example: an operon on the E. coli graph

- Open Examples → **E. coli minigraph (rGFA)**. Its reference is K-12, which the
  page finds in the GenArk hub, so it draws RefSeq's genes for K-12 with no
  setup:

  ![The E. coli example with the genes of K-12 from the GenArk hub](../img/ecoli_genes.png)

- View → **Genes** turns them off, which leaves the graph alone:

  ![The same graph with View → Genes off](../img/ecoli_no_genes.png)

- Save
  [ecoli_hya_operon.gff3](https://github.com/GMOD/panbandage/blob/main/examples/ecoli_hya_operon.gff3),
  a file of the six genes of the hya operon. Its first column is `K12#1#chr`,
  the name the graph gives K-12's chromosome:

  ```text
  ##gff-version 3
  K12#1#chr	RefSeq	gene	1032139	1033257	.	+	.	ID=gene-b0972;Name=hyaA
  K12#1#chr	RefSeq	gene	1033254	1035047	.	+	.	ID=gene-b0973;Name=hyaB
  ```

- Choose File → **Open genes…** and pick the file. The drawing now outlines the
  six genes only, and the key reads `gene, from ecoli_hya_operon.gff3`
- Press `g`, type `hyaB` and press Enter to frame the gene, then click the node
  under it. Its details list `hyaA` to `hyaF` under **Genes**, as in the figure
  at the top of this section

### Limitations

- View → **Colour** has no scheme that colours nodes by gene
- The reference's genes are not placed on other haplotypes. A haplotype's walk
  row draws the gene track of that haplotype's own assembly, or no genes where
  it has none. Such a track can be made by lifting the reference's genes onto
  the assembly with [Liftoff](https://github.com/agshumate/Liftoff), as
  JBrowse's
  [C. elegans pangenome tutorial](https://jbrowse.org/jb2/docs/tutorials/pangenome_celegans/#lane-genes)
  does for 39 strains, colouring each lifted gene by its identity to the
  reference gene, with those under 95% in red. A lifted gene is the reference's
  model placed on the strain, not an annotation of the strain
- The tube maps draw no genes
- A gene file is opened from your computer, not from a url, and a shared link
  does not hold it

### Genes in a shared link

- Whether View → **Genes** is on
- The hubs, the assembly chosen for the reference and its names for the graph's
  sequences, as `genes.data.hubs`, `genes.data.assembly` and
  `genes.data.contigs` ([link reference](links.md))
- Not a gene file opened with **Open genes…**

## Links

The address always describes the view on screen, and File → **Copy link** copies
it. A graph opened from your computer has no link.

After `#`, the address holds one `spec`: JSON in the same grammar the JBrowse
graph plugin and `bandage-figure` read. It states only what differs from the
defaults. Beside it sit `view`, the layout point at the pane's centre and the
zoom as `x,y,scale` (absent when fitted), and `node`, the selected node.

```json
{
  "data": {
    "url": "https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-f8.GRCh38.walks.gz",
    "format": { "type": "walks" },
    "region": "chr6:160614797-160647758",
    "haplotypes": ["HG00097", "HG00133"]
  },
  "layout": { "mode": "ordered" },
  "nodes": { "encoding": { "color": { "field": "depth" } } },
  "walks": [
    {
      "name": "HG00133#1#CM090050.1",
      "encoding": { "color": { "field": "progress" } }
    }
  ],
  "facet": { "field": "walk", "columns": 2 }
}
```

[links.md](links.md) lists what the address holds and the keys panbandage opens
a graph from, and bandage-core's
[graph spec reference](https://github.com/GMOD/bandage-core/blob/main/docs/spec.md)
every key of the spec.

`data.region` is 0-based and half-open, as in a BED file, and means the same cut
in every program that reads the spec: `chr6:160614797-160647758` is the region
typed `chr6:160,614,798-160,647,758` in the location box or the cut dialog.
