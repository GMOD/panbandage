// Ten 1 kb reference nodes. HG1 carries a 90 bp insertion after each and one
// of 3 kb, 13,900 bp in all; HG2 and HG3 walk the reference, so a fold under
// 100 bp gives them one thread and leaves HG1 13,180 bp
export const FOLDED_WALKS = (() => {
  const each = [...Array(10).keys()]
  const ref = each.map(i => `>r${i}`).join('')
  const carrier = each.map(i => `${i === 5 ? '>sv' : ''}>r${i}>i${i}`).join('')
  const links = each.flatMap(i => [
    ...(i < 9 ? [`r${i}\t+\tr${i + 1}`, `i${i}\t+\tr${i + 1}`] : []),
    `r${i}\t+\ti${i}`,
  ])
  return [
    'H\tVN:Z:1.1',
    ...each.flatMap(i => [
      `S\tr${i}\t${'A'.repeat(1000)}`,
      `S\ti${i}\t${'A'.repeat(90)}`,
    ]),
    `S\tsv\t${'A'.repeat(3000)}`,
    ...[...links, 'i4\t+\tsv', 'sv\t+\tr5'].map(link => `L\t${link}\t+\t0M`),
    `W\tGRCh38\t0\tchr6\t0\t10000\t${ref}`,
    `W\tHG1\t1\tc1\t0\t13900\t${carrier}`,
    `W\tHG2\t1\tc2\t0\t10000\t${ref}`,
    `W\tHG3\t1\tc3\t0\t10000\t${ref}`,
  ].join('\n')
})()
