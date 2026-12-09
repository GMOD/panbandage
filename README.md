# panbandage

panbandage draws genome graphs in a web browser, and
[ggbandage](https://github.com/GMOD/ggbandage) draws them in R as ggplot2
figures, from the same layout engine.

Try it at https://gmod.org/panbandage/

![Three HPRC haplotypes threaded through the graph of the amylase genes, each in its own colour](img/amy1_threads.png)

Three HPRC haplotypes threaded through the graph of the amylase genes, with
GRCh38 in dark grey. The threads run side by side where the haplotypes share
sequence and part where they differ, and HG02258#1 passes the repeated copies
more than once, a thread for each pass.

## Genome graphs

A genome graph stores DNA as sequence segments (nodes) joined by links (edges),
in [GFA](https://gfa-spec.github.io/GFA-spec/GFA1.html) files. A pangenome graph
holds many genomes, each haplotype as a walk through the segments, so where
genomes differ their walks take different branches. panbandage opens these and
the de novo assembly graphs [Bandage](https://github.com/rrwick/Bandage) draws.

![The LPA gene in the HPRC human pangenome graph, force-directed](img/kiv2_force.png)

The LPA gene in the HPRC human pangenome graph. Coloured nodes follow chr6 of
GRCh38, the human reference genome, from red to purple, and gold rings mark
LPA's exons. Dark grey nodes hold sequence that GRCh38 lacks, such as the large
loop of extra KIV-2 repeat copies.

## Genes

![An E. coli graph with a gene file opened: six genes outlined in gold and listed for the selected node](img/ecoli_own_genes.png)

panbandage draws gene annotations on the graph's reference:

- A gold outline rings each node an exon overlaps, with the gene's name beside
  it
- A node's hover and its details list the genes it overlaps
- Pressing `g` and typing a gene's name frames that gene
- In walk rows, each haplotype's bar is boxed with the genes annotated on that
  haplotype's own assembly

There are two ways to get them:

- **Automatically.** For a reference panbandage recognises, such as GRCh38 or E.
  coli K-12, it reads the gene track of that assembly from a JBrowse hub. File →
  Choose reference genome… picks the assembly where it finds none
- **From your own file.** File → Open genes… reads a GFF3, GTF or BED file,
  plain or gzipped, whose sequence names match the graph's. The file's genes
  take the place of the gene track while that graph is open. A shared link does
  not hold the file

[Genes in the user guide](docs/guide.md#genes) has a worked example.

## Loading your own data

### GFA

Drag a GFA file (`.gfa` or `.gfa.gz`) onto the page, or choose it in File →
Open. panbandage loads the whole file, so this suits an assembly graph or a
pangenome graph of one region, like the examples. A whole-genome pangenome is
too large to load whole; index it with gfa-to-tabix as below and open a region
of it.

### GFA tabix walk files

Index the GFA once with [gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix),
naming the genome whose coordinates you will search by:

```console
gfa-to-tabix graph.gfa --walks --refs GRCh38 -o graph
```

Host `graph.GRCh38.walks.gz` and its `.idx` directory on a server that answers
range requests and allows cross-origin reads, such as Amazon S3, then paste the
`.walks.gz` url into File → Open and type a region such as
`chr6:160,614,798-160,647,758`. panbandage downloads only that region.

The HPRC release 2 human pangenome is hosted already:
[open LPA from it](https://gmod.org/panbandage/demo/#spec=%7B%22data%22%3A%7B%22url%22%3A%22https%3A%2F%2Fjbrowse.org%2Fdemos%2Fhprc%2Fhprc-v2.1-mc-grch38-f8.GRCh38.walks.gz%22%2C%22format%22%3A%7B%22type%22%3A%22walks%22%7D%2C%22region%22%3A%22chr6%3A160614797-160647758%22%2C%22haplotypes%22%3A%5B%22HG00097%22%2C%22HG00133%22%5D%7D%7D).
[Walk files](docs/walk-files.md) covers these steps with screenshots.

### gbz-base databases

A [gbz-base](https://github.com/jltsiren/gbz-base) database (`.gbz.db`) is an
older source of these graphs, and a walk file is preferred for a new one. To
open a database, paste its url into File → Open and type a region, as for a walk
file.

## Exploring and sharing

- Click a node for its details, or press `g` and type a region or gene name
- Pick a layout from the [Layout](docs/guide.md#layouts) menu, and highlight
  walks from the [Haplotypes](docs/guide.md#highlighting-haplotypes) menu
- File → Copy link shares the view, and File → Export SVG saves it

## Docs

- [User guide](docs/guide.md): layouts, haplotypes and genes
- [Link reference](docs/links.md): what a shared link holds
- [Walk files](docs/walk-files.md): opening a region, step by step
- [How it works](docs/how-it-works.md): Bandage's layout as wasm, walk files and
  haplotype threads
- [Differences from Bandage](docs/differences-from-bandage.md): what each is
  for, and what one has that the other lacks

## Gallery

<table>
<tr>
<td><a href="docs/gallery.md"><img src="img/kiv2_overlay.png" width="260" alt="Three walks overlaid on KIV-2"></a><br>Three walks overlaid on KIV-2</td>
<td><a href="docs/gallery.md"><img src="img/kiv2_strip.png" width="260" alt="Walk rows under the graph"></a><br>Walk rows under the graph</td>
<td><a href="docs/gallery.md"><img src="img/cfh_force.png" width="260" alt="CFH with genes and a deletion"></a><br>CFH with genes and a deletion</td>
</tr>
<tr>
<td><a href="docs/gallery.md"><img src="img/mhc_force.png" width="260" alt="MHC class II with the DRB genes"></a><br>MHC class II with the DRB genes</td>
<td><a href="docs/gallery.md"><img src="img/ecoli_genes.png" width="260" alt="E. coli with K-12 genes"></a><br>E. coli with K-12 genes</td>
<td><a href="docs/gallery.md"><img src="img/assembly_graph.png" width="260" alt="A de novo assembly graph"></a><br>A de novo assembly graph</td>
</tr>
</table>

The genes in these figures were read automatically from JBrowse hubs on
jbrowse.org: the NCBI RefSeq gene track for GRCh38 (hg38) from the hub of the
HPRC assemblies, and the NCBI RefSeq gene track for E. coli K-12 from the GenArk
hub of its assembly, GCF_000005845.2. More in [the gallery](docs/gallery.md).

## See also

- [gfa-to-tabix](https://github.com/GMOD/gfa-to-tabix): writes the walk files
  panbandage reads a region from
- [@gmod/gfa-tabix](https://github.com/GMOD/gfa-tabix-js): reads a region of a
  walk file by url
- [jbrowse-plugin-graphgenomeviewer](https://github.com/GMOD/jbrowse-plugin-graphgenomeviewer):
  these graphs in JBrowse 2
- [ggbandage](https://github.com/GMOD/ggbandage) (R): Bandage-style figures in
  ggplot2
- [Pangenome tutorials on jbrowse.org](https://jbrowse.org/jb2/docs/tutorials/#pangenomes)
- [gbz-base](https://github.com/jltsiren/gbz-base): an older source of these
  graphs

## License

GPL-3.0-or-later, building on [BandageNG](https://github.com/asl/BandageNG) and
[OGDF](https://www.ogdf.uni-osnabrueck.de/)
