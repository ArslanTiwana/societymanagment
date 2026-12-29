import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import QRCode from 'qrcode'
const day = (v) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(v))
function color(hex) {
  const channels = (hex || '').match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i)
  return channels ? rgb(...channels.slice(1).map((c) => parseInt(c, 16) / 255)) : rgb(0.64, 0.27, 0.17)
}
export async function letterPDF({ item, profile, day: now }, origin) {
  const pdf = await PDFDocument.create()
  const regular = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const title = item.letter.title || item.title
  pdf.setTitle(title + ' · ' + item.reference)
  pdf.setAuthor(profile.name)
  const printable = new Set(regular.getCharacterSet())
  const clean = (v) =>
    Array.from(String(v ?? '').replace(/\s+/g, ' '))
      .map((c) => (printable.has(c.codePointAt(0)) ? c : '?'))
      .join('')
  function wrap(value, width, font = regular, size = 11) {
    const lines = []
    let line = ''
    for (const word of clean(value).split(' ')) {
      const next = line ? line + ' ' + word : word
      if (font.widthOfTextAtSize(next, size) <= width) {
        line = next
        continue
      }
      if (line) lines.push(line)
      line = ''
      for (const ch of word) {
        if (font.widthOfTextAtSize(line + ch, size) > width) {
          lines.push(line)
          line = ''
        }
        line += ch
      }
    }
    return [...lines, line]
  }
  const accent = color(profile.accent),
    ink = rgb(0.11, 0.13, 0.13),
    muted = rgb(0.32, 0.32, 0.32),
    rule = rgb(0.88, 0.85, 0.82)
  let page, y
  const text = (s, x, top, size = 11, font = regular, color = ink) =>
    page.drawText(clean(s), { x, y: 842 - top, size, font, color })
  const line = (top, from = 48, to = 547) =>
    page.drawLine({
      start: { x: from, y: 842 - top },
      end: { x: to, y: 842 - top },
      thickness: 0.8,
      color: rule,
    })
  const qr = item.verification
    ? await pdf.embedPng(
        await QRCode.toBuffer(new URL(item.verification, origin).href, {
          width: 450,
          margin: 3,
          errorCorrectionLevel: 'M',
        }),
      )
    : null
  function open() {
    page = pdf.addPage([595, 842])
    page.drawRectangle({ x: 0, y: 833, width: 595, height: 9, color: accent })
    text('SOCIETY OFFICE', 48, 50, 9, bold, accent)
    text(item.reference, 386, 50, 10, bold)
    y = 76
    for (const row of wrap(profile.name, 496, bold, 20)) {
      text(row, 48, y, 20, bold)
      y += 24
    }
    line(y - 4)
    y += 28
    for (const row of wrap(title, 495, bold, 23)) {
      text(row, 48, y, 23, bold)
      y += 28
    }
    const status = item.revoked_at ? 'REVOKED' : item.expires && item.expires < now ? 'EXPIRED' : ''
    text(
      'Issued ' +
        day(item.issued) +
        (item.expires ? '     /     Valid through ' + day(item.expires) : '') +
        (status ? '     /     ' + status : ''),
      48,
      y,
      11,
      bold,
      status ? accent : muted,
    )
    y += 32
    line(676)
    if (qr) {
      page.drawImage(qr, { x: 45, y: 50, width: 108, height: 108 })
      text('Scan for current status', 162, 719, 10, bold)
      text('Check the reference and', 162, 738, 10, regular, muted)
      text('validity before relying on a copy.', 162, 752, 10, regular, muted)
    }
    line(750, 345, 547)
    text('Authorized signature and stamp', 345, 770, 10, regular, muted)
    text('Page ' + pdf.getPageCount(), 505, 816, 9, regular, muted)
  }
  open()
  for (const row of wrap(item.letter.body, 496, regular, 12)) {
    text(row, 48, y, 12)
    y += 18
  }
  y += 12
  for (const [label, value] of item.letter.lines) {
    const labels = wrap(label, 138, bold, 10),
      values = wrap(value, 333)
    for (let i = 0; i < Math.max(labels.length, values.length); i++) {
      if (y > 630) open()
      if (!i) {
        line(y)
        y += 21
      }
      if (labels[i]) text(labels[i], 48, y, 10, bold, muted)
      if (values[i]) text(values[i], 202, y)
      y += 16
    }
    y += 7
  }
  return pdf.save()
}
