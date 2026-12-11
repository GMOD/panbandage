# Changelog

## 0.2.0

The app is panbandage, where it was BandageJS: its page, docs and package, at
gmod.org/panbandage and github.com/GMOD/panbandage. The zip holds the built
site.

- A docs site at gmod.org/panbandage renders the README and docs, with the app
  at /demo, a logo and a page on how panbandage differs from Bandage
- A walk-file cut reads as many haplotypes in full as fit, one by one, and draws
  the rest as hollow marks that show only their length, each with a Load in
  Haplotypes → Length only. The page draws up to 40,000 nodes without asking,
  where it drew 20,000
- File → Open genes… keeps its genes through every new cut of the graph. A
  crowded drawing names its genes beside their pins, thinned evenly, and the key
  says how many are named. A gene the drawing holds part of reads "TNXB (partly
  in view)", and gene names have no gold frame
- A length is written on the node, loop or skip it names. Node names stand
  beside their nodes on a leader where they would cover another name, and a loop
  can be named by the walks that take it, in the loop's colour
- The key is one tighter panel. It names a node colour by depth, length, rank,
  order or frequency as a bar of its colours, and says "skips part of GRCh38
  chr6" and "off GRCh38 chr6's path"
- A skip that no walk takes is a thin dashed link, set apart from the chains of
  short nodes off the reference. A force layout of an rGFA cut arches its skips
  over the reference, so MHC class II's 86 kb skip no longer hangs to a lone
  dot, and an assembly graph's long contigs unfold with FMMM iterations scaled
  to its size
- A circular walk is drawn closed, a gene lands on every pass its walk makes
  through a node, and a folded tube map draws one box for carriers of one copy
  that differ only by small variants
- A gzipped or bgzipped GFA is unzipped whole, every member of it
- A link stating layout mode auto is refused with a pointer to anchored
- Built on bandage-core 29.1.1

## 0.1.0

The first release. The zip holds the built site, which any static web server can
host.

- Opens a GFA file dropped on the page, or a region of a gfa-to-tabix walk file
  or a gbz-base database by URL, downloading only the blocks under the region
- Force-directed layouts, Bandage's FMMM and stress, and reference-anchored
  ones: anchored, sample rows, walk rows, ordered and tube map
- Highlights walks, marks where they branch, and draws genes on the reference
  from the matching assembly in JBrowse's hubs
- File → Copy link shares the view, and File → Export SVG saves it
- Built on bandage-core 21.0.0
