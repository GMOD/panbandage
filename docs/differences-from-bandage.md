# Differences from Bandage

panbandage starts from [Bandage](https://github.com/rrwick/Bandage) and its
maintained fork [BandageNG](https://github.com/asl/BandageNG): the
force-directed layout is BandageNG's layout code and OGDF's FMMM, compiled to
wasm, so an assembly graph draws much as it does on the desktop. The two
programs are for different jobs, though.

- **Bandage** is a desktop tool for de novo assembly graphs: load a whole graph,
  find sequences in it with BLAST, inspect and edit it, save the result
- **panbandage** is a web page for pangenome graphs: open a region of a graph of
  many genomes, see how each haplotype runs through it, read it against a
  reference and its genes, and share the view as a link

Use Bandage to work on an assembly. Use panbandage to look at a pangenome, or to
show someone a graph without asking them to install anything.

## At a glance

| Area            | Bandage                                               | panbandage                                                                                                                         |
| --------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Runs as         | Desktop app (Qt) and a command line                   | A static web page; nothing to install                                                                                              |
| Formats read    | GFA, FASTG, Velvet LastGraph, ASQG, Trinity FASTA     | GFA and rGFA, plain or gzipped; walk files and gbz-base databases by range requests                                                |
| Graph size      | The whole graph in memory                             | A whole GFA, or a region cut from a whole-genome pangenome                                                                         |
| Layout          | FMMM, a different picture each run                    | The same FMMM, seeded so a graph always draws the same; a stress layout and layouts along the reference                            |
| Paths and walks | One path at a time, typed by hand, such as `9+, 12-`  | Every walk drawable: overlaid threads, a panel per walk, walk rows, tube map                                                       |
| Reference       | None                                                  | From rGFA tags or a chosen walk; nodes placed and coloured by reference position                                                   |
| Genes           | None                                                  | Gene tracks read from JBrowse hubs, or your own GFF3, GTF or BED                                                                   |
| Sequence search | BLAST, with hits drawn on nodes                       | None; find by node name, region or gene name                                                                                       |
| Editing         | Remove, duplicate and merge nodes; save GFA and FASTA | None; fold variants, merge unbranched chains and unstrand change only the drawing                                                  |
| Export          | PNG, JPG and SVG; GFA and FASTA                       | SVG                                                                                                                                |
| Sharing a view  | Save an image                                         | The address holds the view; File → Copy link shares it                                                                             |
| Scripting       | `Bandage image`, `info`, `querypaths`, `reduce`       | The same spec draws in R ([ggbandage](https://github.com/GMOD/ggbandage)), in JBrowse, and with `bandage-figure` from bandage-core |

## What panbandage adds

- **Regions of whole-genome pangenomes.** A walk file or a gbz-base database is
  read with a few HTTP range requests, so a 33 kb region of the HPRC release 2
  graph opens without downloading its 1.6 GB walk file. See
  [walk files](walk-files.md)
- **Haplotypes drawn on the graph,** not only listed: threads side by side
  through shared nodes, a thread per pass through a repeat, a panel per walk,
  and walk rows that draw each haplotype along its own length. See
  [highlighting haplotypes](guide.md#highlighting-haplotypes)
- **A reference.** The anchored, ordered, sample-row and tube-map-on-reference
  layouts put nodes at reference positions, and the Reference position colour
  runs along it
- **Genes** on the reference's nodes, read from a JBrowse hub for a recognised
  assembly or from your own file, and on each haplotype's walk row from that
  haplotype's own annotation. See [genes](guide.md#genes)
- **Bubbles** found in the graph, each openable on its own
- **Drawing transforms:** folding small variants into the reference, merging
  unbranched chains, and reading every walk forward
- **The same graph everywhere.** The layout, colours and spec are shared with
  ggbandage and the JBrowse graph genome viewer, so a figure looks the same in a
  paper, a genome browser and a shared link

## What Bandage has that panbandage does not

- **BLAST.** Bandage builds a BLAST database from the graph, draws query hits on
  nodes, and can limit the drawing to the nodes around a hit. panbandage has no
  sequence search
- **Other assembler formats.** FASTG (SPAdes), LastGraph (Velvet), ASQG (SGA)
  and Trinity FASTA must be converted to GFA first
- **Editing and saving the graph.** Bandage removes, duplicates and merges
  nodes, and saves the graph or a selection as GFA or FASTA. panbandage reads
  only; its transforms change the drawing, not the file
- **Node sequences.** Bandage copies a node's or a path's sequence. panbandage's
  node details give length, depth, links, walks and genes, but not the sequence
- **Scope by distance or depth.** Bandage draws only the nodes within some
  number of steps of chosen nodes, or within a depth range. panbandage narrows a
  pangenome by region instead
- **Double-stranded drawing.** Bandage can draw each node and its reverse
  complement as two. panbandage draws one node per segment, marked where it is
  read reverse-complemented
- **Custom labels and colours from a CSV,** and labels showing a node's depth or
  BLAST hits
- **Graph statistics** from `Bandage info`, such as N50, total length and dead
  ends
- **Raster export.** panbandage exports SVG only
- **Multi-node selection.** panbandage selects and drags one node at a time

## Neither is a replacement for the other

A de novo assembly opens in both, and panbandage draws it with Bandage's layout.
Bandage remains the tool for working on one: finding a gene in it with BLAST,
cleaning it up, saving the result. panbandage is for the graphs Bandage was not
built for: pangenomes too large to load, whose meaning lies in the haplotypes
and the reference rather than in the assembly's contigs.
