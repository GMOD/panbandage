# Changelog

## 0.5.0

Built on @jbrowse/bandage-core 32.0.0 and @gmod/gfa-tabix 14.1.0.

- Under stress or the anchored and ordered modes, an inversion's two links draw
  as a loop round the stretch they turn, keyed "turns to read <reference>
  backwards", and a long skip lying flat on the reference under stress arches
  over it; FMMM draws as before
- The key's fold line says how many variants are hidden and under what size,
  "1,040 variants under 5.1 kb hidden", on a tube map as on a force drawing
- Layout › Fold variants offers Auto to a tube map: nothing folds where every
  column gets 16 px of the pane, else variants under the smallest of 3, 10, 50
  and 1000 bp whose columns do
- An exon too short for its outline is outlined as a capsule
- A skip in a graph without walks draws solid, not dashed

## 0.4.0

Built on @jbrowse/bandage-core 31.0.1 and @gmod/gfa-tabix 14.1.0.

- The key gives a thickness scale as one wedge, thin end to thick, beside its
  range, "1 to 4 walks", where it drew a bar each for the most walks, half and
  one. Under lifted walks the wedge is in the backdrop's grey at full strength
- A node's hover gives its share of the haplotypes drawn, "50% of the 2
  haplotypes drawn", and a link's hover the share of them that take it
- A graph whose reference W line has `*` for its start names no place on a
  contig for a node or a skip, opens no linear view at a node and binds no
  assembly or genes: its nodes still lie along the reference walk's steps, but
  the file says nowhere where that walk starts
- A link whose graph is over the node limit leaves its view and walks out of the
  next graph opened where Draw anyway is ignored, and Draw anyway still draws
  them

## 0.3.0

Built on @jbrowse/bandage-core 30.3.0 and @gmod/gfa-tabix 14.1.0.

- A force layout folds sites too small to draw, under 2π node thicknesses, and
  says so in one key line: "351 sites under 1 kb folded, 10 carried by most
  haplotypes", for a graph folded to threads too. An allele too small to draw in
  place of reference that is not draws as one dashed skip, labelled with the
  reference it skips, and a long skip is laid out as long as the reference it
  replaces (ADR-008), so CFH's 84.7 kb skip draws as a lens
- Find zooms until the site it names reaches the line it folds under
- A graph whose reference lies on more than one contig is laid out by force,
  where the layouts along the reference drew chr1 over chr2
- Sample rows and the anchored layout draw a walk-file departure over the
  reference it skips, where a deletion spanning the window left its row empty
- A node's hover states its depth only where the file states one, and no rank
- A layout or force engine picked inside a popped bubble draws that bubble
  alone: Back draws the graph as it was, and Copy link keeps naming it
- An assembly remembered for a sample wins over a hub that names the sample
- A link whose graph fails to open leaves its view and walks out of the next
  graph opened
- The reference dialog opens with its remember box ticked, keeps a pick while it
  reads hubs, and never writes back a hub the user removed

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
